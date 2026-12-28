import type { CityConfig } from '../../_core/cityConfig';
import { MEMORY_CACHE_TTL } from '../../_core/feed/cacheManager';
import { LruCache } from '../../_core/feed/LruCache';
import { currentBuild, type StaticBuild } from '../../_core/staticData';
import { GTFS_CONFIG, tripBucketId } from './config';
import { NO_TRIP, tripInBucket, type OldTripBucketFile, type Trip, type TripBucketFile } from './tripBucket';
import type { Station } from './types';

/**
 * Stops of single trips, keyed by `${build.key}:${tripId}` - what every caller reads. Holding whole
 * trip files as `Station` objects instead filled the isolate heap until garbage collection alone
 * overran the CPU limit.
 */
const tripStopsCache = new LruCache<Trip>({
    maxEntries: GTFS_CONFIG.TRIP_STOPS_CACHE_MAX_ENTRIES,
    ttlMs: MEMORY_CACHE_TTL.TWO_HOURS_MS
});

/**
 * The last few buckets as parsed, keyed by `${build.key}:${bucketId}`, so a vehicle build asking for many
 * trips of one bucket in a row parses it once. Holds parsed buckets only, never a read under way.
 */
const rawBucketCache = new LruCache<TripBucketFile | OldTripBucketFile>({
    maxEntries: GTFS_CONFIG.TRIP_BUCKETS_CACHE_MAX_ENTRIES,
    ttlMs: MEMORY_CACHE_TTL.TWO_HOURS_MS
});

/** A bucket's parsed JSON; null when the file cannot be read. */
async function getTripBucket(build: StaticBuild, bucketId: string): Promise<TripBucketFile | OldTripBucketFile | null> {
    const key = `${build.key}:${bucketId}`;
    const held = rawBucketCache.get(key);
    if (held) return held;

    const res = await build.fetch(`trip_buckets/${bucketId}.json`);
    if (!res.ok) return null;
    const bucket = JSON.parse(await res.text()) as TripBucketFile | OldTripBucketFile;
    rawBucketCache.set(key, bucket);
    return bucket;
}

/** Whether a stop has a position; stops the static data could not place carry `[0, 0]`. */
export function isLocated(station: Station): boolean {
    return station.coordinates[0] !== 0 || station.coordinates[1] !== 0;
}

/** A trip's ordered stops and service from its `trip_buckets/<bucket>.json` file, read once for both. */
export async function getTrip(city: CityConfig, tripId: string): Promise<Trip> {
    const build = await currentBuild(city.slug);
    const cacheKey = `${build.key}:${tripId}`;
    const cached = tripStopsCache.get(cacheKey);
    if (cached !== undefined) return cached;

    try {
        const bucket = await getTripBucket(build, tripBucketId(tripId));
        if (!bucket) return NO_TRIP;

        const trip = tripInBucket(bucket, tripId);
        tripStopsCache.set(cacheKey, trip);
        return trip;
    } catch (e) {
        console.error('Failed to get trip stops:', e);
        return NO_TRIP;
    }
}

/** A trip's ordered stops. Empty when unknown. */
export async function getTripStops(city: CityConfig, tripId: string): Promise<Station[]> {
    return (await getTrip(city, tripId)).stations;
}
