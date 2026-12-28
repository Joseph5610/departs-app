import { isFields } from '../../_core/utils/fields';
import { formatGtfsTime } from '../../../shared/time';
import type { GtfsContinuation } from './continuations';
import type { GtfsTripConnection, Station } from './types';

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

function unpackTrip({ days, stops, trips }: TripBucketFile, tripId: string): Trip {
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

/** The format before `TripBucketFile`: stops by trip id, `$days` and `$trips` beside them. Read until every network is published in the new one. */
export type OldTripBucketFile = Record<string, unknown>;

interface OldTripStop {
    stop_id: string;
    name?: string;
    arrival_time: string;
    departure_time: string;
    lon?: number;
    lat?: number;
    zone_id?: string | null;
    is_request_stop?: boolean;
    connections?: GtfsTripConnection[];
    continues_as?: GtfsContinuation;
}

const oldStation = (s: OldTripStop, idx: number): Station => ({
    id: s.stop_id,
    name: s.name || 'Unknown',
    sequence: idx + 1,
    arrival_time: s.arrival_time,
    departure_time: s.departure_time,
    coordinates: [Number(s.lon) || 0, Number(s.lat) || 0],
    is_wheelchair_accessible: null,
    zone_id: s.zone_id ?? null,
    is_request_stop: s.is_request_stop,
    connections: s.connections,
    continues_as: s.continues_as,
});

const isNumber = (v: unknown): v is number => typeof v === 'number';

function oldService({ $days: days, $trips: trips }: OldTripBucketFile, tripId: string): TripService | null {
    if (!Array.isArray(days) || !isFields(trips)) return null;
    const raw = trips[tripId];
    if (!Array.isArray(raw) || !isNumber(raw[0]) || !isNumber(raw[1]) || !isNumber(raw[2])) return null;
    return { days: days.filter((d): d is string => typeof d === 'string'), window: [raw[0], raw[1], raw[2]], routeId: typeof raw[3] === 'string' && raw[3] ? raw[3] : undefined };
}

const isPacked = (file: TripBucketFile | OldTripBucketFile): file is TripBucketFile => 'days' in file;

/** A trip of a bucket, unpacked on its own; empty when the bucket does not list it. */
export function tripInBucket(file: TripBucketFile | OldTripBucketFile, tripId: string): Trip {
    if (isPacked(file)) return unpackTrip(file, tripId);
    const raw = file[tripId];
    return { stations: Array.isArray(raw) ? raw.map(oldStation) : [], service: oldService(file, tripId) };
}
