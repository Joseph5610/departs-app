import { formatGtfsTime } from '../../../shared/time';
import type { Station } from './types';

/** When and on which days a trip runs, and its route: what a detail needs beyond the stops. */
export interface TripService {
    /** YYYYMMDD service days `dayFlags` refers to; a connection's own `dayFlags` uses the same days. */
    days: string[];
    /** `[start_mins, end_mins, dayFlags]` */
    window: [number, number, number];
    /** Undefined for a trip the timetable gives no route. */
    routeId?: string;
}

export interface Trip {
    stations: Station[];
    service: TripService | null;
}

export const NO_TRIP: Trip = { stations: [], service: null };

/** One `trip_buckets/` file (departs-data `TripBucketFile`). */
export interface TripBucketFile {
    /** YYYYMMDD service days the `dayFlags` bitmasks refer to. */
    days: string[];
    /** `[stop_id, name, zone_id, lon, lat]`, the position left out for a stop without one. */
    stops: [string, string, string | null, number?, number?][];
    /** `TripCalls` as JSON strings, by trip id. */
    trips: Record<string, string>;
}

/**
 * `[start_mins, end_mins, dayFlags, route_id, calls, request_stops?, extras?]`: `calls` repeats `[stopIndex, arrMin,
 * dwellMin]`, `arrMin` counted from the previous departure; the last two name calls by position.
 */
type TripCalls = [number, number, number, string, number[], number[]?, Record<string, CallExtras>?];
type CallExtras = Pick<Station, 'connections' | 'continues_as'>;

const toSeconds = (minutes: number): number => Math.round(minutes * 60);

/** A trip of a bucket, unpacked on its own; empty when the bucket does not list it. */
export function tripInBucket({ days, stops, trips }: TripBucketFile, tripId: string): Trip {
    if (!Object.hasOwn(trips, tripId)) return NO_TRIP;
    const [startMin, endMin, dayFlags, routeId, calls, requestStops, extrasAt] = JSON.parse(trips[tripId]) as TripCalls;
    const requested = new Set(requestStops);
    const stations: Station[] = [];
    let departure = 0;
    for (let n = 0; n < calls.length; n += 3) {
        const [id, name, zoneId, lon = 0, lat = 0] = stops[calls[n]];
        const arrival = departure + toSeconds(calls[n + 1]);
        departure = arrival + toSeconds(calls[n + 2]);
        const at = stations.length;
        stations.push({
            id,
            name: name || 'Unknown',
            sequence: at + 1,
            arrival_time: formatGtfsTime(arrival),
            departure_time: formatGtfsTime(departure),
            coordinates: [lon, lat],
            is_wheelchair_accessible: null,
            zone_id: zoneId,
            is_request_stop: requested.has(at),
            connections: extrasAt?.[at]?.connections,
            continues_as: extrasAt?.[at]?.continues_as,
        });
    }
    return { stations, service: { days, window: [startMin, endMin, dayFlags], routeId: routeId || undefined } };
}
