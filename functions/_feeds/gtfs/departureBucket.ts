import type { GtfsContinuation } from './continuations';
import type { GtfsDepartureExtras, GtfsDepartureTuple } from './types';

/** One `departure_buckets/` file (departs-data `DepartureBucketFile`). */
export interface DepartureBucketFile {
    /** Midnight each service day's times count from, in epoch ms. */
    days: number[];
    routes: string[];
    headsigns: string[];
    /** The platforms of every station hashed into the bucket. */
    stations: Record<string, string[]>;
    /** `StopRows` as JSON strings, by stop id. */
    stops: Record<string, string>;
}

/**
 * Trip ids joined by commas; `[routeIndex, headsignIndex, minutes, dayFlags, wheelchair * 2 + isRequestStop]` of each
 * departure in one list, in time order; and the extras of those that have any, by position.
 */
type StopRows = [string, number[], Record<string, PackedExtras>?];

interface PackedExtras {
    /** `[trip_id, routeIndex, arrival minutes, min_transfer_s, max_wait_s]` */
    feeders?: [string, number, number, number, number][];
    continues?: GtfsContinuation;
}

/** The format before `DepartureBucketFile`: rows by stop id, `$stations` beside them. Read until every network is published in the new one. */
export type OldDepartureBucketFile = Record<string, GtfsDepartureTuple[]> & { $stations?: Record<string, string[]> };

/** A departure bucket whose stops are unpacked one by one as they are asked for. */
export interface DepartureBucket {
    /** Absent from an old bucket without a station list. */
    stations?: Record<string, string[]>;
    /** A stop's departures on every service day, soonest first; undefined when the bucket has none for it. */
    rowsOf(stopId: string): GtfsDepartureTuple[] | undefined;
}

const NUMBERS_PER_ROW = 5;

/** Published minutes are rounded; the second they stand for is exact. */
const toMs = (minutes: number): number => Math.round(minutes * 60) * 1000;

function unpackExtras({ feeders, continues }: PackedExtras, midnight: number, routes: string[]): GtfsDepartureExtras {
    return {
        ...(feeders ? { feeders: feeders.map(([tripId, route, arrival, minTransferS, maxWaitS]) => [tripId, routes[route], midnight + toMs(arrival), minTransferS, maxWaitS]) } : {}),
        ...(continues ? { continues } : {}),
    };
}

function unpackRows({ days, routes, headsigns }: DepartureBucketFile, packed: string): GtfsDepartureTuple[] {
    const [ids, numbers, extrasAt] = JSON.parse(packed) as StopRows;
    const tripIds = ids.split(',');
    const rows: GtfsDepartureTuple[] = [];
    for (let day = 0; day < days.length; day++) {
        for (let i = 0, n = 0; i < tripIds.length; i++, n += NUMBERS_PER_ROW) {
            if (!(numbers[n + 3] & (1 << day))) continue;
            const flags = numbers[n + 4];
            const at = days[day] + toMs(numbers[n + 2]);
            const extras = extrasAt?.[i];
            if (extras) rows.push([tripIds[i], routes[numbers[n]], headsigns[numbers[n + 1]], at, flags >> 1, flags & 1, unpackExtras(extras, days[day], routes)]);
            else rows.push([tripIds[i], routes[numbers[n]], headsigns[numbers[n + 1]], at, flags >> 1, flags & 1]);
        }
    }
    // A day's trips run past midnight into the next day's.
    return rows.sort((a, b) => a[3] - b[3]);
}

const isPacked = (file: DepartureBucketFile | OldDepartureBucketFile): file is DepartureBucketFile => 'days' in file;

export function openDepartureBucket(file: DepartureBucketFile | OldDepartureBucketFile): DepartureBucket {
    if (!isPacked(file)) return { stations: file.$stations, rowsOf: stopId => file[stopId] };
    return {
        stations: file.stations,
        rowsOf: stopId => (Object.hasOwn(file.stops, stopId) ? unpackRows(file, file.stops[stopId]) : undefined),
    };
}
