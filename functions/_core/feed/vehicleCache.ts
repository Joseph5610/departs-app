import { readEdgeCache, writeEdgeCache } from '../ApiClient';
import type { AppFleetField, LiveVehicleCollection, LiveVehicleExtras } from '../types';
import { listedVehicle, unlistedExtras } from './fleetList';
import { FLEET_CACHE } from '../config';

const utf8 = new TextEncoder();
const fromUtf8 = new TextDecoder();

/** What is stored behind the listed fleet: read by details, boards and MCP, never sent with the map's answer. */
interface FleetExtras {
    /** By position in `features`; absent when no vehicle has any. */
    vehicles?: (LiveVehicleExtras | null)[];
    /** Licence plates by `vehicle_id`, where the network has them apart from it. */
    plates?: Record<string, string>;
}

/** A built fleet before it is stored. */
export interface FleetToStore {
    collection: LiveVehicleCollection;
    feedEtag?: string;
    plates?: Record<string, string>;
    /** What the list has beyond every network's fields. */
    fleetFields: readonly AppFleetField[];
}

function concat(a: Uint8Array, b: Uint8Array): Uint8Array {
    const joined = new Uint8Array(a.length + b.length);
    joined.set(a);
    joined.set(b, a.length);
    return joined;
}

/**
 * A network's built fleet (every vehicle mapped and, for GTFS-RT networks, assigned to a trip), kept
 * serialized so the map's unfiltered request is answered without parsing it. `_domain` builds it; this
 * is the one place - in `_core/feed`, per the layering rule `_domain` never touches `ApiClient` directly
 * - that reads or writes it. Shared by every network that caches its whole mapped collection at the
 * edge: GTFS-RT cities key it by `citySlug`, Golemio's single Prague feed by its own fixed key.
 */
export class CachedFleet {
    private parsed: LiveVehicleCollection | undefined;
    private parsedExtras: FleetExtras | undefined;
    private answer: { status: string; bytes: Uint8Array } | undefined;

    /**
     * `stored` is the listed collection's JSON, `listedLength` bytes long, followed by its `FleetExtras`: one
     * entry, so the two are always of one build. The collection is without `last_updated` and `status`: both
     * change without the vehicles changing, so a re-stamp reuses it as it is.
     */
    constructor(
        readonly builtAt: number,
        readonly stored: Uint8Array,
        readonly listedLength: number,
        readonly lastUpdated: string | undefined,
        /** The ETag of the feed publication this was built from, for a conditional re-read. */
        readonly feedEtag: string | undefined,
        private readonly base?: LiveVehicleCollection
    ) {}

    static of({ collection, feedEtag, plates, fleetFields }: FleetToStore, builtAt: number): CachedFleet {
        const base = { ...collection, last_updated: undefined, status: undefined };
        const vehicles = collection.features.map(f => unlistedExtras(f, fleetFields));
        const extras: FleetExtras = { vehicles: vehicles.some(v => v !== null) ? vehicles : undefined, plates };
        const listed = utf8.encode(JSON.stringify({ ...base, features: collection.features.map(f => listedVehicle(f, fleetFields)) }));
        return new CachedFleet(builtAt, concat(listed, utf8.encode(JSON.stringify(extras))), listed.length, collection.last_updated, feedEtag, base);
    }

    /**
     * The map's answer: the listed JSON with `last_updated` and `status` appended as bytes, so the fleet
     * is encoded once per build rather than once per answer. Never mutate the returned bytes.
     */
    answerBytes(status: string): Uint8Array {
        if (this.answer?.status === status) return this.answer.bytes;
        const lastUpdated = this.lastUpdated === undefined ? '' : `,"last_updated":${JSON.stringify(this.lastUpdated)}`;
        // The listed JSON is an object, so its last byte is the closing brace the tail replaces.
        const bytes = concat(this.stored.subarray(0, this.listedLength - 1), utf8.encode(`${lastUpdated},"status":"${status}"}`));
        this.answer = { status, bytes };
        return bytes;
    }

    /** The collection with everything known of each vehicle, parsed on first use. Shared by every request in the isolate: never mutate it. */
    get collection(): LiveVehicleCollection {
        this.parsed ??= { ...(this.base ?? this.parse()), last_updated: this.lastUpdated };
        return this.parsed;
    }

    /** Licence plates by `vehicle_id`; empty for a network with none. */
    get plates(): Record<string, string> {
        return this.extras.plates ?? {};
    }

    private get extras(): FleetExtras {
        this.parsedExtras ??= JSON.parse(fromUtf8.decode(this.stored.subarray(this.listedLength))) as FleetExtras;
        return this.parsedExtras;
    }

    private parse(): LiveVehicleCollection {
        const listed = JSON.parse(fromUtf8.decode(this.stored.subarray(0, this.listedLength))) as LiveVehicleCollection;
        this.extras.vehicles?.forEach((extras, i) => Object.assign(listed.features[i].properties, extras));
        return listed;
    }

    /** This build as read now from an unchanged feed: same vehicles, new read time. */
    restamped(lastUpdated: string): CachedFleet {
        return new CachedFleet(Date.now(), this.stored, this.listedLength, lastUpdated, this.feedEtag, this.base ?? this.parsed);
    }
}

const BUILT_AT_HEADER = 'X-Fleet-Built-At';
const LAST_UPDATED_HEADER = 'X-Fleet-Last-Updated';
const FEED_ETAG_HEADER = 'X-Fleet-Feed-Etag';
const LISTED_LENGTH_HEADER = 'X-Fleet-Listed-Length';

/** This isolate's newest build per key, so a warm isolate skips both the Cache API and the parse. */
const inMemory = new Map<string, CachedFleet>();

/** Versioned with the stored JSON's shape, so a build stored in an older shape is never read as this one. */
function cacheKey(key: string): string {
    return `vehicles_fleet_v3_${key}`;
}

async function readEdgeFleet(key: string): Promise<CachedFleet | null> {
    const res = await readEdgeCache(cacheKey(key));
    if (!res) return null;
    const builtAt = Number(res.headers.get(BUILT_AT_HEADER));
    const listedLength = Number(res.headers.get(LISTED_LENGTH_HEADER));
    if (!(builtAt > 0 && listedLength > 0)) return null;
    return new CachedFleet(builtAt, new Uint8Array(await res.arrayBuffer()), listedLength, res.headers.get(LAST_UPDATED_HEADER) ?? undefined, res.headers.get(FEED_ETAG_HEADER) ?? undefined);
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
 * The fleet every network serves: the newest cached build while younger than `freshMs`, else a new
 * one from `build` (handed the cached build, to re-stamp it when the feed is unchanged), else the
 * cached build while younger than `staleMs`. Null when there is none to serve.
 */
export async function currentFleet(key: string, build: (stored: CachedFleet | null) => Promise<CachedFleet | null>): Promise<CachedFleet | null> {
    const cached = await readCachedFleet(key);
    if (cached && Date.now() - cached.builtAt < FLEET_CACHE.FRESH_MS) return cached;
    const built = await build(cached);
    if (built) return built;
    return cached && Date.now() - cached.builtAt < FLEET_CACHE.STALE_MS ? cached : null;
}

/**
 * Stores a freshly built fleet in this isolate and at the edge for `FLEET_CACHE.STALE_MS`. Awaited by default; a
 * caller with a `waitUntil` can instead let the edge write run past its response, so the build's own cost is the
 * only one charged to this request.
 */
export async function writeCachedFleet(key: string, fleet: FleetToStore, waitUntil?: (promise: Promise<unknown>) => void): Promise<CachedFleet> {
    return storeFleet(key, CachedFleet.of(fleet, Date.now()), waitUntil);
}

/** Stores `fleet` re-stamped as read now; its vehicles are unchanged, so nothing is serialized again. */
export async function restampCachedFleet(key: string, fleet: CachedFleet, lastUpdated: string, waitUntil?: (promise: Promise<unknown>) => void): Promise<CachedFleet> {
    return storeFleet(key, fleet.restamped(lastUpdated), waitUntil);
}

async function storeFleet(key: string, entry: CachedFleet, waitUntil?: (promise: Promise<unknown>) => void): Promise<CachedFleet> {
    inMemory.set(key, entry);
    const headers = new Headers({
        'Content-Type': 'application/octet-stream',
        [BUILT_AT_HEADER]: String(entry.builtAt),
        [LISTED_LENGTH_HEADER]: String(entry.listedLength),
    });
    if (entry.lastUpdated) headers.set(LAST_UPDATED_HEADER, entry.lastUpdated);
    if (entry.feedEtag) headers.set(FEED_ETAG_HEADER, entry.feedEtag);
    const write = writeEdgeCache(cacheKey(key), new Response(entry.stored, { headers }), FLEET_CACHE.STALE_MS / 1000);
    if (waitUntil) waitUntil(write); else await write;
    return entry;
}
