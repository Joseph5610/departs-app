import type { TripOnClock } from '../../../_feeds/gtfs/schedule';
import type { TripCalls } from '../../../_feeds/gtfs/stopTimes';
import type { LocalClock } from '../../../_core/utils/time';
import { distanceToSegmentMeters } from '../../../../shared/geo';

/** A reported vehicle, for placing it against the timetable of trips its feed does not name. */
export interface ReportedPosition {
    latitude: number;
    longitude: number;
    /** Seconds; positive is late. */
    delaySecs: number | null;
}

export interface ScheduleFitOptions {
    /** How long before its first or after its last stop a trip still counts as running. */
    marginSecs: number;
    /** A candidate further than this from the vehicle is not its trip. */
    maxDistanceM: number;
}

/**
 * How far the vehicle is from where the trip's timetable, shifted by its delay, puts it now;
 * null when the trip is not running then.
 */
export function distanceFromSchedule(position: ReportedPosition, trip: TripOnClock, times: TripCalls, clock: LocalClock, marginSecs: number): number | null {
    const { departureSecs, arrivalSecs, coords } = times;
    if (departureSecs.length === 0) return null;
    const tripSecs = (clock.mins - trip.offsetMins) * 60 - (position.delaySecs ?? 0);
    if (tripSecs < departureSecs[0] - marginSecs || tripSecs > arrivalSecs[arrivalSecs.length - 1] + marginSecs) return null;

    let at = 0;
    for (let i = 0; i < departureSecs.length; i++) if (departureSecs[i] <= tripSecs) at = i;
    const next = Math.min(at + 1, departureSecs.length - 1);
    const from = coords[at], to = coords[next];
    return distanceToSegmentMeters(position.latitude, position.longitude, from[1], from[0], to[1], to[0]);
}

/**
 * Whether the trip runs now for a vehicle this late, by its schedule window alone. Where it does not,
 * `distanceFromSchedule` is null, so its calls need no reading.
 */
export function runsNow({ delaySecs }: ReportedPosition, trip: TripOnClock, window: readonly number[], clock: LocalClock, marginSecs: number): boolean {
    const tripSecs = (clock.mins - trip.offsetMins) * 60 - (delaySecs ?? 0);
    return tripSecs >= window[0] * 60 - marginSecs && tripSecs <= window[1] * 60 + marginSecs;
}

/** A candidate trip and how far its timetable puts it from the vehicle now. */
export interface ScheduleFit extends TripOnClock {
    distanceM: number;
}

/**
 * The candidate whose timetable puts it closest to the vehicle now, within `maxDistanceM`; null when none fits.
 * `endsAt` keeps only trips whose last located stop is the vehicle's reported destination.
 */
export async function closestRunningTrip(
    position: ReportedPosition,
    candidates: readonly TripOnClock[],
    timesOf: (tripId: string) => Promise<TripCalls | null>,
    clock: LocalClock,
    options: ScheduleFitOptions,
    endsAt?: (stopId: string) => boolean
): Promise<ScheduleFit | null> {
    let best: ScheduleFit | null = null;
    let bestDistance = options.maxDistanceM;
    for (const candidate of candidates) {
        const times = await timesOf(candidate.tripId);
        if (!times) continue;
        const lastStopId = times.stopIds[times.stopIds.length - 1];
        if (endsAt && lastStopId && !endsAt(lastStopId)) continue;
        const distance = distanceFromSchedule(position, candidate, times, clock, options.marginSecs);
        if (distance !== null && distance < bestDistance) { bestDistance = distance; best = { ...candidate, distanceM: distance }; }
    }
    return best;
}
