import type { GtfsRoute } from '../../../_feeds/gtfs/gtfsData';
import { routeIdOf, runningTrips, type Schedule, type TripOnClock } from '../../../_feeds/gtfs/schedule';
import type { TripTrack } from '../../../_feeds/gtfs/tripTracks';
import type { LocalClock } from '../../../_core/utils/time';
import { JIHLAVA_CONFIG } from '../../../_feeds/jihlava/config';
import type { JihlavaVehicleReport } from '../../../_feeds/jihlava/jihlavaVehicleFeed';
import { closestRunningTrip } from '../../gtfs/vehicles/scheduleFit';
import { distanceMeters } from '../../../../shared/geo';

const PLATFORM_ELP = /^(\d+)-/;

/** Upper-cased line name -> the hour's trips of that line, built once per loaded schedule. */
const indexes = new WeakMap<Schedule, Map<string, string[]>>();

function tripsByLine(schedule: Schedule, routes: Record<string, GtfsRoute>): Map<string, string[]> {
    const existing = indexes.get(schedule);
    if (existing) return existing;
    const index = new Map<string, string[]>();
    for (const tripId in schedule.trips) {
        const routeId = routeIdOf(schedule, tripId);
        const name = routeId ? routes[routeId]?.name : undefined;
        if (!name) continue;
        const key = String(name).toUpperCase();
        const trips = index.get(key);
        if (trips) trips.push(tripId);
        else index.set(key, [tripId]);
    }
    indexes.set(schedule, index);
    return index;
}

/**
 * The candidate calling at the vehicle's last stop (`isLastStop`) whose timetable, shifted by the delay,
 * has it between that stop and the next one now, or nearest to that, within `LAST_STOP_FIT_MIN`.
 */
async function lastStopTrip(
    report: JihlavaVehicleReport,
    isLastStop: (stopId: string) => boolean,
    candidates: readonly TripOnClock[],
    trackOf: (tripId: string) => Promise<TripTrack | null>,
    clock: LocalClock,
    endsAt: (stopId: string) => boolean
): Promise<TripOnClock | null> {
    const due = clock.mins - (report.delaySecs ?? 0) / 60;
    let best: TripOnClock | null = null;
    let bestGap = Infinity;
    for (const candidate of candidates) {
        const track = await trackOf(candidate.tripId);
        if (!track || !endsAt(track.stopIds[track.stopIds.length - 1]!)) continue;
        const at = (i: number) => track.departureSecs[i]! / 60 + candidate.offsetMins;
        track.stopIds.forEach((stopId, i) => {
            if (!isLastStop(stopId)) return;
            const left = at(i);
            const next = i + 1 < track.stopIds.length ? at(i + 1) : left;
            const gap = due < left ? left - due : due > next ? due - next : 0;
            if (gap <= JIHLAVA_CONFIG.LAST_STOP_FIT_MIN && gap < bestGap) { bestGap = gap; best = candidate; }
        });
    }
    return best;
}

/**
 * The trip a Jihlava vehicle is on. The live layer names no trip, only the line, the destination, the
 * last stop reached and the delay, and its positions can stand still for minutes. So the line's trip
 * towards that destination due at that last stop now wins, then one due at that very platform whatever
 * its terminus; without one, the trip whose timetable,
 * shifted by the delay, puts it closest to the vehicle.
 */
export async function matchJihlavaTrip(
    report: JihlavaVehicleReport,
    schedule: Schedule,
    routes: Record<string, GtfsRoute>,
    elpStations: ReadonlyMap<number, string>,
    trackOf: (tripId: string) => Promise<TripTrack | null>,
    clock: LocalClock
): Promise<TripOnClock | null> {
    const marginSecs = JIHLAVA_CONFIG.SCHEDULE_FIT_MARGIN_S;
    const lineTrips = tripsByLine(schedule, routes).get(report.lineName.toUpperCase()) ?? [];
    const stationOf = (elp: number) => elpStations.get(elp) ?? String(elp);
    // Trips call at platforms `<elp>-<post>`; the layer names stops by ELP id alone.
    const stationOfStop = (stopId: string) => {
        const elp = PLATFORM_ELP.exec(stopId)?.[1];
        return elp ? stationOf(Number(elp)) : stopId;
    };
    const destination = report.finalStop !== null ? stationOf(report.finalStop) : null;
    const endsAt = (stopId: string) => destination === null || stationOfStop(stopId) === destination;
    const candidates = runningTrips(schedule, lineTrips, clock, marginSecs / 60);
    if (report.lastStop !== null) {
        const lastStation = stationOf(report.lastStop);
        const fromLastStop = await lastStopTrip(report, (stopId) => stationOfStop(stopId) === lastStation, candidates, trackOf, clock, endsAt);
        if (fromLastStop) return fromLastStop;
        // The layer can name a terminus past the timetable's (a stretch the JDF leaves out); the exact platform keeps the direction.
        if (report.lastPost !== null) {
            const platform = `${report.lastStop}-${report.lastPost}`;
            const atPlatform = await lastStopTrip(report, (stopId) => stopId === platform, candidates, trackOf, clock, () => true);
            if (atPlatform) return atPlatform;
        }
    }
    return closestRunningTrip(
        { latitude: report.latitude, longitude: report.longitude, delaySecs: report.delaySecs },
        candidates,
        trackOf,
        clock,
        { marginSecs, maxDistanceM: JIHLAVA_CONFIG.RUNNING_TRIP_FIT_M },
        endsAt
    );
}

/** Whether a halted vehicle stands at the platform of its trip it reports as its last stop. */
export function isAtReportedStop(report: JihlavaVehicleReport, track: TripTrack | null): boolean {
    if (!track || report.speed !== 0 || report.lastStop === null || report.lastPost === null) return false;
    const i = track.stopIds.indexOf(`${report.lastStop}-${report.lastPost}`);
    return i >= 0 && distanceMeters(report.latitude, report.longitude, track.lat[i]!, track.lon[i]!) <= JIHLAVA_CONFIG.AT_STOP_M;
}
