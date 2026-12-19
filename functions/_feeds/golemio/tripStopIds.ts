import type { Env } from '../../_core/types';
import { UPSTREAM_TTL_S } from '../../_core/config';
import { MEMORY_CACHE_TTL } from '../../_core/feed/cacheManager';
import { LruCache } from '../../_core/feed/LruCache';
import { golemioClient } from './GolemioClient';
import { GOLEMIO_CONFIG } from './config';
import { isFields, num, str } from '../../_core/utils/fields';

/** Stop id by stop sequence from a GTFS trip with its stop times; null when any stop time is unreadable. */
export function readTripStopIds(raw: unknown): Map<number, string> | null {
    if (!isFields(raw) || !Array.isArray(raw.stop_times)) return null;
    const ids = new Map<number, string>();
    for (const stopTime of raw.stop_times) {
        if (!isFields(stopTime)) return null;
        const stopId = str(stopTime.stop_id);
        const sequence = num(stopTime.stop_sequence);
        if (stopId === undefined || sequence === undefined) return null;
        ids.set(sequence, stopId);
    }
    return ids;
}

/** Stop id by stop sequence, per trip id. */
const stopIdsByTrip = new LruCache<Map<number, string>>({
    maxEntries: GOLEMIO_CONFIG.TRIP_STOP_IDS_CACHED,
    ttlMs: MEMORY_CACHE_TTL.TWO_HOURS_MS
});

const NO_STOP_IDS = new Map<number, string>();

/** Trips whose lookup just failed, so a detail refreshed every few seconds doesn't refetch them. */
const failedTrips = new LruCache<true>({
    maxEntries: GOLEMIO_CONFIG.TRIP_STOP_IDS_CACHED,
    ttlMs: GOLEMIO_CONFIG.TRIP_STOP_IDS_RETRY_MS
});

/**
 * A trip's GTFS stop ids by stop sequence, from Golemio's GTFS trip endpoint: its public trip and
 * vehicle-position endpoints leave `stop_id` empty. Empty when the trip is unknown or the read fails.
 */
export async function getTripStopIds(env: Env, tripId: string): Promise<Map<number, string>> {
    const held = stopIdsByTrip.get(tripId);
    if (held) return held;
    if (failedTrips.get(tripId)) return NO_STOP_IDS;

    try {
        const res = await golemioClient.fetch(`/v2/gtfs/trips/${tripId}`, env, {
            cacheTtl: UPSTREAM_TTL_S.GOLEMIO_TRIPS,
            cf: { cacheTtl: UPSTREAM_TTL_S.GOLEMIO_TRIPS },
            searchParams: { includeStopTimes: 'true' }
        });
        if (!res.ok) {
            failedTrips.set(tripId, true);
            return NO_STOP_IDS;
        }
        const ids = readTripStopIds(await res.json());
        if (!ids) {
            console.error(`Golemio GTFS trip stop times changed shape for ${tripId}`);
            failedTrips.set(tripId, true);
            return NO_STOP_IDS;
        }
        stopIdsByTrip.set(tripId, ids);
        return ids;
    } catch (err) {
        console.warn(`Golemio GTFS trip stop times unavailable for ${tripId}:`, err);
        failedTrips.set(tripId, true);
        return NO_STOP_IDS;
    }
}
