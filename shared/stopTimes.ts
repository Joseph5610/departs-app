/** `stop_times/<HH>.json` as the app and the server read it. Plain TypeScript without imports: both builds compile it. */

/**
 * When and where every trip a vehicle may be running in one clock hour calls (departs-data `StopTimesFile`). A trip
 * repeats `[stopIndex, arrMin, dwellMin]`; `arrMin` is service-day minutes for the first call and minutes since the
 * previous departure after it. It comes as an array or as that array's JSON string, parsed only when the trip is asked for.
 */
export interface StopTimesFile {
    stops: string[];
    /** `[lon, lat]` of each entry of `stops`. */
    coords: [number, number][];
    trips: Record<string, string | number[]>;
}

/** A trip's located calls in travel order, times in service-day seconds. The arrays run parallel. */
export interface TripTimes {
    stopIds: string[];
    /** `[lon, lat]` */
    coords: [number, number][];
    arrivalSecs: number[];
    departureSecs: number[];
}

/** An hour's file with its trips decoded on first use. */
export interface StopTimesIndex {
    file: StopTimesFile;
    decoded: Map<string, TripTimes>;
}

export const indexStopTimes = (file: StopTimesFile): StopTimesIndex => ({ file, decoded: new Map() });

/** A trip's calls, decoded once per index; undefined when the hour does not list it. */
export function tripTimesOf(index: StopTimesIndex, tripId: string): TripTimes | undefined {
    let trip = index.decoded.get(tripId);
    if (!trip) {
        if (!Object.hasOwn(index.file.trips, tripId)) return undefined;
        trip = decodeTrip(index.file, index.file.trips[tripId]);
        index.decoded.set(tripId, trip);
    }
    return trip.stopIds.length > 0 ? trip : undefined;
}

function decodeTrip({ stops, coords }: StopTimesFile, stored: string | number[]): TripTimes {
    const row = typeof stored === 'string' ? JSON.parse(stored) as number[] : stored;
    const trip: TripTimes = { stopIds: [], coords: [], arrivalSecs: [], departureSecs: [] };
    let departure = 0;
    for (let i = 0; i + 2 < row.length; i += 3) {
        const arrival = departure + row[i + 1];
        departure = arrival + row[i + 2];
        trip.stopIds.push(stops[row[i]]);
        trip.coords.push(coords[row[i]]);
        trip.arrivalSecs.push(arrival * 60);
        trip.departureSecs.push(departure * 60);
    }
    return trip;
}
