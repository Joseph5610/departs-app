import type { TripOnClock } from '../../../_feeds/gtfs/schedule';
import type { TripTrack } from '../../../_feeds/gtfs/tripTracks';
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
export function distanceFromSchedule(position: ReportedPosition, trip: TripOnClock, track: TripTrack, clock: LocalClock, marginSecs: number): number | null {
    const { departureSecs, lat, lon, lastArrivalSecs } = track;
    if (departureSecs.length === 0) return null;
    const tripSecs = (clock.mins - trip.offsetMins) * 60 - (position.delaySecs ?? 0);
    if (tripSecs < departureSecs[0] - marginSecs || tripSecs > lastArrivalSecs + marginSecs) return null;

    let at = 0;
    for (let i = 0; i < departureSecs.length; i++) if (departureSecs[i] <= tripSecs) at = i;
    const next = Math.min(at + 1, departureSecs.length - 1);
    return distanceToSegmentMeters(position.latitude, position.longitude, lat[at], lon[at], lat[next], lon[next]);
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
    trackOf: (tripId: string) => Promise<TripTrack | null>,
    clock: LocalClock,
    options: ScheduleFitOptions,
    endsAt?: (stopId: string) => boolean
): Promise<ScheduleFit | null> {
    let best: ScheduleFit | null = null;
    let bestDistance = options.maxDistanceM;
    for (const candidate of candidates) {
        const track = await trackOf(candidate.tripId);
        if (!track) continue;
        const lastStopId = track.stopIds[track.stopIds.length - 1];
        if (endsAt && lastStopId && !endsAt(lastStopId)) continue;
        const distance = distanceFromSchedule(position, candidate, track, clock, options.marginSecs);
        if (distance !== null && distance < bestDistance) { bestDistance = distance; best = { ...candidate, distanceM: distance }; }
    }
    return best;
}
