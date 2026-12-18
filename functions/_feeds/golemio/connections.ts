import { GOLEMIO_CONFIG } from "./config";
import { MEMORY_CACHE_TTL } from "../../_core/feed/cacheManager";
import { LruCache } from "../../_core/feed/LruCache";
import { currentBuild, type StaticBuild } from "../../_core/staticData";
import { bucketOf } from "../../../shared/buckets";

/** `[to_trip_id, line, route_type, headsign, departure_time, min_transfer_s, max_wait_s, dayFlags]` */
type OnwardRow = [string, string, string, string, string, number, number, number];
/** `[from_trip_id, line, route_type, arrival_ms, min_transfer_s, max_wait_s]` - one row per day the feeder trip runs, timestamp already resolved to that day. */
export type FeederRow = [string, string, string, number, number, number];
/** `[trip_id, line, route_type, headsign, departure_time]` */
export type ContinuationRow = [string, string, string, string, string];

export interface TripConnections {
    d: number;
    /** By `stop_sequence`: Golemio's trip detail keeps GTFS sequences but omits stop ids. */
    out?: Record<string, OnwardRow[]>;
    in?: Record<string, FeederRow[]>;
    continues?: ContinuationRow;
}

/** `prague/connection_buckets/`, built by departs-data from the PID GTFS. */
export interface LiveConnections {
    days: string[];
    trips: Record<string, TripConnections>;
}

const buckets = new LruCache<LiveConnections>({ maxEntries: GOLEMIO_CONFIG.CONNECTION_BUCKETS_CACHED, ttlMs: MEMORY_CACHE_TTL.TWO_HOURS_MS });

/** One bucket file; null when it cannot be read. Only parsed files are kept, never a read under way. */
async function fetchBucket(build: StaticBuild, bucketId: string): Promise<LiveConnections | null> {
    const key = `${build.key}:${bucketId}`;
    try {
        const res = await build.fetch(`${GOLEMIO_CONFIG.CONNECTION_BUCKETS_DIR}/${bucketId}.json`);
        if (!res.ok) {
            console.error(`Failed to fetch Prague connection bucket ${bucketId}:`, res.status);
            return null;
        }
        const bucket = JSON.parse(await res.text()) as LiveConnections;
        buckets.set(key, bucket);
        return bucket;
    } catch (e) {
        console.error(`Failed to load Prague connection bucket ${bucketId}:`, e);
        return null;
    }
}

/**
 * The connections of the given trips, read from only the buckets holding them: a board or a detail
 * names a handful of the network's trips. Null when none could be read, which leaves departures and
 * trip detail exactly as Golemio returns them.
 */
export async function getLiveConnections(tripIds: Iterable<string | undefined>): Promise<LiveConnections | null> {
    const bucketIds = new Set<string>();
    for (const tripId of tripIds) if (tripId) bucketIds.add(bucketOf(tripId, GOLEMIO_CONFIG.CONNECTION_BUCKET_COUNT));

    const build = await currentBuild('prague');
    const files: LiveConnections[] = [];
    const missing: string[] = [];
    for (const bucketId of bucketIds) {
        const held = buckets.get(`${build.key}:${bucketId}`);
        if (held) files.push(held);
        else missing.push(bucketId);
    }
    // Past the cap a board shows some trips without connections until a later poll has fetched the rest.
    const fetched = await Promise.all(missing.slice(0, GOLEMIO_CONFIG.CONNECTION_BUCKETS_PER_REQUEST).map(bucketId => fetchBucket(build, bucketId)));
    for (const file of fetched) if (file) files.push(file);
    if (files.length === 0) return null;
    if (files.length === 1) return files[0];
    return { days: files[0].days, trips: Object.assign({}, ...files.map(file => file.trips)) };
}
