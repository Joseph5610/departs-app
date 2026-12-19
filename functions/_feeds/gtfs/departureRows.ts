import type { CityConfig } from '../../_core/cityConfig';
import { MEMORY_CACHE_TTL } from '../../_core/feed/cacheManager';
import { LruCache } from '../../_core/feed/LruCache';
import { currentBuild, type StaticBuild } from '../../_core/staticData';
import { departuresBucketId, GTFS_CONFIG } from './config';
import type { GtfsDepartureTuple } from './types';
import { parseStopRequest } from '../../../shared/stopIds';

/**
 * Departure rows by `${build.key}:${stopId}`.
 *
 * The rows carry absolute timestamps and are rebuilt daily, so they are static within a request
 * window; only the realtime overlay is time-sensitive. Holding them keeps the 10s departure poll
 * from re-parsing a whole bucket (~100KB) every time.
 */
const rowsByStop = new LruCache<GtfsDepartureTuple[]>({
    maxEntries: GTFS_CONFIG.DEPARTURE_ROWS_CACHE_MAX_ENTRIES,
    ttlMs: MEMORY_CACHE_TTL.TWO_HOURS_MS
});

/** `[station]` for a platform, `[null, ...platforms]` for a station. */
export type StopRelation = [string] | [null, ...string[]];

/** The key of a departure bucket's station list (departs-data `BUCKET_STATIONS_KEY`). */
const BUCKET_STATIONS_KEY = '$stations';

const NO_PARENTS: ReadonlyMap<string, string> = new Map();

export type DepartureBucket = Record<string, GtfsDepartureTuple[]> & { [BUCKET_STATIONS_KEY]?: Record<string, string[]> };

/** Each station's platforms by `${build.key}:${stationId}`, read from the buckets' `$stations`; `[]` marks an id that is no station. */
const stationPlatforms = new LruCache<string[]>({
    maxEntries: GTFS_CONFIG.STATION_PLATFORMS_CACHE_MAX_ENTRIES,
    ttlMs: MEMORY_CACHE_TTL.TWO_HOURS_MS
});

/** Buckets just read, settled only: a board reads its bucket for the station lookup and then again for its rows. */
const recentBuckets = new LruCache<DepartureBucket>({
    maxEntries: GTFS_CONFIG.RECENT_BUCKETS_MAX_ENTRIES,
    ttlMs: GTFS_CONFIG.RECENT_BUCKETS_TTL_MS
});

async function loadBucket(build: StaticBuild, bucketId: string): Promise<DepartureBucket | null> {
    const key = `${build.key}:${bucketId}`;
    const held = recentBuckets.get(key);
    if (held) return held;
    const bucket = await fetchBucket(build, bucketId);
    if (bucket) recentBuckets.set(key, bucket);
    return bucket;
}

/** A departure bucket, its station lists kept for `getStationPlatforms`; null when it cannot be read. */
async function fetchBucket(build: StaticBuild, bucketId: string): Promise<DepartureBucket | null> {
    try {
        const res = await build.fetch(`departure_buckets/${bucketId}.json`);
        if (!res.ok) return null;
        const bucket = JSON.parse(await res.text()) as DepartureBucket;
        for (const [station, platforms] of Object.entries(bucket[BUCKET_STATIONS_KEY] ?? {})) stationPlatforms.set(`${build.key}:${station}`, platforms);
        return bucket;
    } catch (e) {
        console.error(`Failed to load departures bucket ${bucketId} of ${build.key}:`, e);
        return null;
    }
}

/** The platforms of each of `ids` that is a station, from the departure buckets the stations hash into. */
export async function getStationPlatforms(city: CityConfig, ids: string[]): Promise<Map<string, string[]>> {
    const build = await currentBuild(city.slug);
    const found = new Map<string, string[]>();
    const missing: string[] = [];
    for (const id of ids) {
        const held = stationPlatforms.get(`${build.key}:${id}`);
        if (held === undefined) missing.push(id);
        else if (held.length) found.set(id, held);
    }
    const bucketIds = new Set(missing.map(id => departuresBucketId(id, NO_PARENTS)));
    await Promise.all(Array.from(bucketIds, async (bucketId) => {
        const bucket = await loadBucket(build, bucketId);
        // A bucket with a station list names every station hashed into it, so an id it lacks is no station.
        if (!bucket?.[BUCKET_STATIONS_KEY]) return;
        for (const id of missing) {
            if (departuresBucketId(id, NO_PARENTS) !== bucketId) continue;
            const platforms = bucket[BUCKET_STATIONS_KEY][id];
            if (platforms) found.set(id, platforms);
            else stationPlatforms.set(`${build.key}:${id}`, []);
        }
    }));
    return found;
}

/**
 * The relations of the stops the requested values name: a `station:platforms` value names its platforms' station,
 * and a station's platforms are listed in its departure bucket. A platform named without its station has none.
 */
export async function getStopRelations(city: CityConfig, values: string[]): Promise<Map<string, StopRelation>> {
    const relations = new Map<string, StopRelation>();
    const stations = new Set<string>();
    const loose: string[] = [];
    for (const value of values) {
        const { station, parts } = parseStopRequest(value);
        if (station) {
            stations.add(station);
            for (const part of parts) if (part !== station) relations.set(part, [station]);
        } else {
            loose.push(...parts);
        }
    }
    const platformsOf = await getStationPlatforms(city, [...stations, ...loose]);
    for (const [station, platforms] of platformsOf) relations.set(station, [null, ...platforms]);
    return relations;
}

/**
 * The timetable rows of the given stops, one subrequest per bucket they share and none for stops
 * already held. A stop the data does not know simply has no rows. `parentOf` names the station of
 * each platform among them, whose bucket holds its rows.
 */
export async function getDepartureRows(city: CityConfig, stopIds: string[], parentOf: ReadonlyMap<string, string>): Promise<Map<string, GtfsDepartureTuple[]>> {
    const build = await currentBuild(city.slug);
    const rows = new Map<string, GtfsDepartureTuple[]>();
    const missing: string[] = [];

    for (const id of stopIds) {
        const held = rowsByStop.get(`${build.key}:${id}`);
        if (held !== undefined) rows.set(id, held);
        else missing.push(id);
    }
    if (missing.length === 0) return rows;

    const byBucket = new Map<string, string[]>();
    for (const id of missing) {
        const bucketId = departuresBucketId(id, parentOf);
        const ids = byBucket.get(bucketId);
        if (ids) ids.push(id);
        else byBucket.set(bucketId, [id]);
    }

    await Promise.all(Array.from(byBucket, async ([bucketId, ids]) => {
        const bucket = await loadBucket(build, bucketId);
        if (!bucket) return;
        for (const [id, tuples] of rowsInBucket(bucket, ids)) {
            if (tuples) rowsByStop.set(`${build.key}:${id}`, tuples);
            rows.set(id, tuples ?? []);
        }
    }));

    return rows;
}

/**
 * Each stop's rows in `bucket`: `[]` for a platform the bucket files without departures, undefined for an id
 * it does not file at all (a platform asked without its station, read from the wrong bucket), never to be held.
 */
export function rowsInBucket(bucket: DepartureBucket, ids: string[]): Map<string, GtfsDepartureTuple[] | undefined> {
    const stationLists = bucket[BUCKET_STATIONS_KEY];
    const filed = stationLists ? new Set(Object.values(stationLists).flat()) : undefined;
    return new Map(ids.map(id => [id, bucket[id] ?? (!filed || filed.has(id) ? [] : undefined)]));
}
