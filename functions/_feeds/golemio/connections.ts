import { GOLEMIO_CONFIG } from "./config";
import { MEMORY_CACHE_TTL } from "../../_core/feed/cacheManager";
import { LruCache } from "../../_core/feed/LruCache";
import { currentBuild, type StaticBuild } from "../../_core/staticData";
import { bucketOf } from "../../../shared/buckets";

/** `[to_trip_id, line, route_type, headsign, departure_time, min_transfer_s, max_wait_s, dayFlags]` */
type OnwardRow = [string, string, string, string, string, number, number, number];
/** `[trip_id, line, route_type, headsign, departure_time]` */
export type ContinuationRow = [string, string, string, string, string];

export interface TripConnections {
    d: number;
    /** By `stop_sequence`: Golemio's trip detail keeps GTFS sequences but omits stop ids. */
    out?: Record<string, OnwardRow[]>;
    continues?: ContinuationRow;
}

/** `prague/connection_buckets/`, built by departs-data from the PID GTFS; a board reads its connections from `departure_buckets/`. */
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

/** The bucket holding a trip's connections; null when it cannot be read, which leaves the trip detail as Golemio returns it. */
export async function getLiveConnections(tripId: string): Promise<LiveConnections | null> {
    const bucketId = bucketOf(tripId, GOLEMIO_CONFIG.CONNECTION_BUCKET_COUNT);
    const build = await currentBuild('prague');
    return buckets.get(`${build.key}:${bucketId}`) ?? fetchBucket(build, bucketId);
}
