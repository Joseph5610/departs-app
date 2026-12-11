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

/** The candidate starting nearest now from the stop the vehicle still stands at: the layer holds its delay at zero until it leaves. */
async function waitingAtStart(
    report: JihlavaVehicleReport,
    startStation: string,
    stationOfStop: (stopId: string) => string,
    candidates: readonly TripOnClock[],
    trackOf: (tripId: string) => Promise<TripTrack | null>,
    clock: LocalClock,
    endsAt: (stopId: string) => boolean
): Promise<TripOnClock | null> {
    let best: TripOnClock | null = null;
    let bestGap = Infinity;
    for (const candidate of candidates) {
        const track = await trackOf(candidate.tripId);
        if (!track || stationOfStop(track.stopIds[0]) !== startStation || !endsAt(track.stopIds[track.stopIds.length - 1])) continue;
        if (distanceMeters(report.latitude, report.longitude, track.lat[0], track.lon[0]) > JIHLAVA_CONFIG.AT_START_STOP_M) continue;
        const gap = Math.abs(track.departureSecs[0] / 60 + candidate.offsetMins - clock.mins);
        if (gap < bestGap) { bestGap = gap; best = candidate; }
    }
    return best;
}

/**
 * The trip a Jihlava vehicle is on. The live layer names no trip, only the line, the destination and
 * the delay, so the line's trip running now towards that destination whose timetable, shifted by the
 * delay, puts it closest to the vehicle wins.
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
    const running = await closestRunningTrip(
        { latitude: report.latitude, longitude: report.longitude, delaySecs: report.delaySecs },
        candidates,
        trackOf,
        clock,
        { marginSecs, maxDistanceM: JIHLAVA_CONFIG.RUNNING_TRIP_FIT_M },
        endsAt
    );
    if (running || report.lastStop === null) return running;
    return waitingAtStart(report, stationOf(report.lastStop), stationOfStop, candidates, trackOf, clock, endsAt);
}

/** Whether a halted vehicle stands at the platform of its trip it reports as its last stop. */
export function isAtReportedStop(report: JihlavaVehicleReport, track: TripTrack | null): boolean {
    if (!track || report.speed !== 0 || report.lastStop === null || report.lastPost === null) return false;
    const i = track.stopIds.indexOf(`${report.lastStop}-${report.lastPost}`);
    return i >= 0 && distanceMeters(report.latitude, report.longitude, track.lat[i]!, track.lon[i]!) <= JIHLAVA_CONFIG.AT_STOP_M;
}
