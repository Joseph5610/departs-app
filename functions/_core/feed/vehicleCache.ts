import { readEdgeCache, writeEdgeCache } from '../ApiClient';
import type { AppVehicleCollection, AppVehicleFeature } from '../types';
import { FLEET_CACHE } from '../config';

const utf8 = new TextEncoder();
const fromUtf8 = new TextDecoder();

/** Six decimals, about 10 cm: feeds send up to 15. */
const roundCoordinate = (degrees: number) => Math.round(degrees * 1e6) / 1e6;

/** A vehicle as `/vehicles` sends it, the same fields in every city: every client polls the whole fleet, so the rest is left to the detail. */
const listedVehicle = ({ geometry, properties: p }: AppVehicleFeature): AppVehicleFeature => ({
    type: 'Feature',
    geometry: geometry && { type: 'Point', coordinates: [roundCoordinate(geometry.coordinates[0]), roundCoordinate(geometry.coordinates[1])] },
    properties: {
        vehicle_id: p.vehicle_id,
        gtfs_trip_id: p.gtfs_trip_id,
        route_id: p.route_id,
        route_short_name: p.route_short_name,
        route_type: p.route_type,
        bearing: p.bearing,
        delay: p.delay,
        state_position: p.state_position,
        origin_timestamp: p.origin_timestamp,
        last_stop_id: p.last_stop_id,
    },
});

/**
 * A network's built fleet (every vehicle mapped and, for GTFS-RT networks, assigned to a trip), kept
 * serialized for the edge copy. `_domain` builds it; this
 * is the one place - in `_core/feed`, per the layering rule `_domain` never touches `ApiClient` directly
 * - that reads or writes it. Shared by every network that caches its whole mapped collection at the
 * edge: GTFS-RT cities key it by `citySlug`, Golemio's single Prague feed by its own fixed key.
 */
export class CachedFleet {
    private parsed: AppVehicleCollection | undefined;
    private text: string | undefined;
    private encoded: Uint8Array | undefined;
    private answer: { status: string; bytes: Uint8Array } | undefined;
    /** Licence plates by `vehicle_id`, once read; see `readFleetPlates`. Unset for networks with none. */
    plates: Record<string, string> | undefined;

    /**
     * `json` is the collection without `last_updated` and `status`, as text or UTF-8: both change without
     * the vehicles changing, so a re-stamp reuses it as it is.
     */
    constructor(
        readonly builtAt: number,
        json: string | Uint8Array,
        readonly lastUpdated: string | undefined,
        /** The ETag of the feed publication this was built from, for a conditional re-read. */
        readonly feedEtag: string | undefined,
        private readonly base?: AppVehicleCollection
    ) {
        if (typeof json === 'string') this.text = json;
        else this.encoded = json;
    }

    /** The stored JSON as text. */
    get json(): string {
        this.text ??= fromUtf8.decode(this.encoded);
        return this.text;
    }

    /** The stored JSON as UTF-8, encoded once: what the edge copy holds. */
    get bytes(): Uint8Array {
        this.encoded ??= utf8.encode(this.text);
        return this.encoded;
    }

    /**
     * The map's answer, its vehicles as `listedVehicle` sends them, encoded once per build rather than once
     * per answer. Never mutate the returned bytes.
     */
    answerBytes(status: string): Uint8Array {
        if (this.answer?.status === status) return this.answer.bytes;
        const bytes = utf8.encode(JSON.stringify({ ...this.collection, features: this.collection.features.map(listedVehicle), status }));
        this.answer = { status, bytes };
        return bytes;
    }

    /** The collection, parsed on first use. Shared by every request in the isolate: never mutate it. */
    get collection(): AppVehicleCollection {
        this.parsed ??= { ...(this.base ?? JSON.parse(this.json) as AppVehicleCollection), last_updated: this.lastUpdated };
        return this.parsed;
    }

    /** This build as read now from an unchanged feed: same vehicles, new read time. */
    restamped(lastUpdated: string): CachedFleet {
        const entry = new CachedFleet(Date.now(), this.encoded ?? this.json, lastUpdated, this.feedEtag, this.base ?? this.parsed);
        entry.plates = this.plates;
        return entry;
    }
}

const BUILT_AT_HEADER = 'X-Fleet-Built-At';
const LAST_UPDATED_HEADER = 'X-Fleet-Last-Updated';
const FEED_ETAG_HEADER = 'X-Fleet-Feed-Etag';

/** This isolate's newest build per key, so a warm isolate skips both the Cache API and the parse. */
const inMemory = new Map<string, CachedFleet>();

/** Versioned with the stored JSON's shape, so a build stored in an older shape is never read as this one. */
function cacheKey(key: string): string {
    return `vehicles_fleet_v2_${key}`;
}

/** Plates are a separate entry, so the fleet answer never carries them and only a detail reads them. */
function platesKey(key: string): string {
    return `vehicles_fleet_plates_${key}`;
}

/** The licence plates stored with `fleet`'s key, by `vehicle_id`; empty when none were stored. */
export async function readFleetPlates(key: string, fleet: CachedFleet): Promise<Record<string, string>> {
    if (fleet.plates) return fleet.plates;
    const res = await readEdgeCache(platesKey(key));
    fleet.plates = res ? await res.json() as Record<string, string> : {};
    return fleet.plates;
}

async function readEdgeFleet(key: string): Promise<CachedFleet | null> {
    const res = await readEdgeCache(cacheKey(key));
    if (!res) return null;
    const builtAt = Number(res.headers.get(BUILT_AT_HEADER));
    if (!Number.isFinite(builtAt) || builtAt <= 0) return null;
    return new CachedFleet(builtAt, new Uint8Array(await res.arrayBuffer()), res.headers.get(LAST_UPDATED_HEADER) ?? undefined, res.headers.get(FEED_ETAG_HEADER) ?? undefined);
}

/**
 * The newest build cached for `key`: this isolate's own while younger than `FLEET_CACHE.FRESH_MS`, else whichever of
 * it and the edge copy (possibly rebuilt by another isolate) is newer. Null on a miss or with no Cache API.
 */
async function readCachedFleet(key: string): Promise<CachedFleet | null> {
    const local = inMemory.get(key);
    if (local && Date.now() - local.builtAt < FLEET_CACHE.FRESH_MS) return local;

    const edge = await readEdgeFleet(key);
    const newest = edge && (!local || edge.builtAt > local.builtAt) ? edge : local ?? null;
    if (newest) inMemory.set(key, newest);
    return newest;
}

/**
 * The fleet every network serves: the newest cached build while younger than `FRESH_MS`, else a new
 * one from `build` (handed the cached build, to re-stamp it when the feed is unchanged), else the
 * cached build while younger than `STALE_MS`. Null when there is none to serve.
 */
export async function currentFleet(key: string, build: (stored: CachedFleet | null) => Promise<CachedFleet | null>): Promise<CachedFleet | null> {
    const cached = await readCachedFleet(key);
    if (cached && Date.now() - cached.builtAt < FLEET_CACHE.FRESH_MS) return cached;
    const built = await build(cached);
    if (built) return built;
    return cached && Date.now() - cached.builtAt < FLEET_CACHE.STALE_MS ? cached : null;
}

/**
 * Stores a freshly built fleet, and its licence plates when given, in this isolate and at the edge for
 * `FLEET_CACHE.STALE_MS`. Awaited by default; a caller with a `waitUntil` can instead let the edge write run
 * past its response, so the build's own cost is the only one charged to this request.
 */
export async function writeCachedFleet(
    key: string,
    collection: AppVehicleCollection,
    feedEtag?: string,
    plates?: Record<string, string>,
    waitUntil?: (promise: Promise<unknown>) => void
): Promise<CachedFleet> {
    const base = { ...collection, last_updated: undefined, status: undefined };
    const entry = new CachedFleet(Date.now(), JSON.stringify(base), collection.last_updated, feedEtag, base);
    if (plates) entry.plates = plates;
    const write = storeFleet(key, entry, plates);
    if (waitUntil) waitUntil(write); else await write;
    return entry;
}

/** Stores `fleet` re-stamped as read now; its vehicles and plates are unchanged, so neither is serialized again. */
export async function restampCachedFleet(key: string, fleet: CachedFleet, lastUpdated: string, waitUntil?: (promise: Promise<unknown>) => void): Promise<CachedFleet> {
    const entry = fleet.restamped(lastUpdated);
    const write = storeFleet(key, entry);
    if (waitUntil) waitUntil(write); else await write;
    return entry;
}

async function storeFleet(key: string, entry: CachedFleet, plates?: Record<string, string>): Promise<void> {
    const ttlS = FLEET_CACHE.STALE_MS / 1000;
    inMemory.set(key, entry);
    const headers = new Headers({ 'Content-Type': 'application/json', [BUILT_AT_HEADER]: String(entry.builtAt) });
    if (entry.lastUpdated) headers.set(LAST_UPDATED_HEADER, entry.lastUpdated);
    if (entry.feedEtag) headers.set(FEED_ETAG_HEADER, entry.feedEtag);
    const tasks = [writeEdgeCache(cacheKey(key), new Response(entry.bytes, { headers }), ttlS)];
    if (plates) tasks.push(writeEdgeCache(platesKey(key), new Response(JSON.stringify(plates), { headers: { 'Content-Type': 'application/json' } }), ttlS));
    await Promise.all(tasks);
}
