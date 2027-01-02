import type { GtfsRoute } from '../../../_feeds/gtfs/gtfsData';
import { routeIdOf, runningTrips, type Schedule, type TripOnClock } from '../../../_feeds/gtfs/schedule';
import type { TripCalls } from '../../../_feeds/gtfs/stopTimes';
import type { LocalClock } from '../../../_core/utils/time';
import { JIHLAVA_CONFIG } from '../../../_feeds/jihlava/config';
import type { JihlavaVehicleReport } from '../../../_feeds/jihlava/jihlavaVehicleFeed';
import { closestRunningTrip } from '../../gtfs/vehicles/scheduleFit';
import { distanceMeters } from '../../../../shared/geo';

/** The station the live layer's ELP stop id stands for; the id itself when the timetable does not know it. */
export const stationOfElp = (elpStations: ReadonlyMap<number, string>, elp: number): string => elpStations.get(elp) ?? String(elp);

const PLATFORM_ELP = /^(\d+)-/;

/** A matched trip; a lower `rank` is a surer match, so it keeps a trip two vehicles are matched to. */
export interface JihlavaTripMatch extends TripOnClock {
    rank: number;
}

/** Rank bases of the matching steps, each above the largest gap (minutes) or distance (metres) of the one before. */
const RANK = { LAST_STOP: 0, WAITING: 1_000, PLATFORM: 2_000, POSITION: 3_000 } as const;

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
    timesOf: (tripId: string) => Promise<TripCalls | null>,
    clock: LocalClock,
    endsAt: (stopId: string) => boolean
): Promise<{ trip: TripOnClock; gapMins: number } | null> {
    const due = clock.mins - (report.delaySecs ?? 0) / 60;
    let best: TripOnClock | null = null;
    let bestGap = Infinity;
    for (const candidate of candidates) {
        const times = await timesOf(candidate.tripId);
        if (!times || !endsAt(times.stopIds[times.stopIds.length - 1]!)) continue;
        const at = (i: number) => times.departureSecs[i]! / 60 + candidate.offsetMins;
        times.stopIds.forEach((stopId, i) => {
            if (!isLastStop(stopId)) return;
            const left = at(i);
            const next = i + 1 < times.stopIds.length ? at(i + 1) : left;
            const gap = due < left ? left - due : due > next ? due - next : 0;
            if (gap <= JIHLAVA_CONFIG.LAST_STOP_FIT_MIN && gap < bestGap) { bestGap = gap; best = candidate; }
        });
    }
    return best ? { trip: best, gapMins: bestGap } : null;
}

/**
 * A trip leaving the vehicle's last stop (`isFirstStop`) as its first stop towards its destination: the layer names
 * the next trip's destination while the vehicle waits for it. With `startsAt` (minutes on the clock) the one leaving
 * nearest to then, within `WAITING_START_TOLERANCE_MIN`; else the one leaving soonest, within `WAITING_TRIP_LEAD_MIN`.
 */
async function waitingTrip(
    isFirstStop: (stopId: string) => boolean,
    candidates: readonly TripOnClock[],
    timesOf: (tripId: string) => Promise<TripCalls | null>,
    clock: LocalClock,
    endsAt: (stopId: string) => boolean,
    startsAt: number | null
): Promise<{ trip: TripOnClock; offMins: number } | null> {
    let best: { trip: TripOnClock; offMins: number } | null = null;
    for (const candidate of candidates) {
        const times = await timesOf(candidate.tripId);
        if (!times || !isFirstStop(times.stopIds[0]!) || !endsAt(times.stopIds[times.stopIds.length - 1]!)) continue;
        const start = times.departureSecs[0]! / 60 + candidate.offsetMins;
        const offMins = startsAt !== null ? Math.abs(start - startsAt) : start - clock.mins;
        const fits = startsAt !== null
            ? offMins <= JIHLAVA_CONFIG.WAITING_START_TOLERANCE_MIN
            : offMins >= 0 && offMins <= JIHLAVA_CONFIG.WAITING_TRIP_LEAD_MIN;
        if (fits && (!best || offMins < best.offMins)) best = { trip: candidate, offMins };
    }
    return best;
}

/**
 * The trip a Jihlava vehicle is on. The live layer names no trip, only the line, the destination, the
 * last stop reached and the delay, and its positions can stand still for minutes. So the line's trip
 * towards that destination due at that last stop now wins, then one due at that very platform whatever
 * its terminus; without one, the trip whose timetable, shifted by the delay, puts it closest to the vehicle.
 * A halted vehicle not on such a trip waits for the next one leaving its stop; one from the layer of waiting vehicles
 * waits for the trip leaving when that layer says. Trips in `taken` belong to other vehicles.
 */
export async function matchJihlavaTrip(
    report: JihlavaVehicleReport,
    schedule: Schedule,
    routes: Record<string, GtfsRoute>,
    elpStations: ReadonlyMap<number, string>,
    timesOf: (tripId: string) => Promise<TripCalls | null>,
    clock: LocalClock,
    taken: ReadonlySet<string> = new Set()
): Promise<JihlavaTripMatch | null> {
    const marginSecs = JIHLAVA_CONFIG.SCHEDULE_FIT_MARGIN_S;
    const lineTrips = tripsByLine(schedule, routes).get(report.lineName.toUpperCase()) ?? [];
    const stationOf = (elp: number) => stationOfElp(elpStations, elp);
    // Trips call at platforms `<elp>-<post>`; the layer names stops by ELP id alone.
    const stationOfStop = (stopId: string) => {
        const elp = PLATFORM_ELP.exec(stopId)?.[1];
        return elp ? stationOf(Number(elp)) : stopId;
    };
    const destination = report.finalStop !== null ? stationOf(report.finalStop) : null;
    const endsAt = (stopId: string) => destination === null || stationOfStop(stopId) === destination;
    const notTaken = (candidate: TripOnClock) => !taken.has(candidate.tripId);
    if (report.isWaiting) {
        // Its layer gives the delay as minus the time until the trip leaves.
        const startsIn = -(report.delaySecs ?? 0) / 60;
        if (report.lastStop === null || destination === null) return null;
        const lastStation = stationOf(report.lastStop);
        const margin = Math.max(startsIn, 0) + JIHLAVA_CONFIG.WAITING_START_TOLERANCE_MIN;
        const upcoming = runningTrips(schedule, lineTrips, clock, margin).filter(notTaken);
        const waiting = await waitingTrip((stopId) => stationOfStop(stopId) === lastStation, upcoming, timesOf, clock, endsAt, clock.mins + startsIn);
        return waiting ? { ...waiting.trip, rank: RANK.WAITING + waiting.offMins } : null;
    }
    const candidates = runningTrips(schedule, lineTrips, clock, marginSecs / 60).filter(notTaken);
    if (report.lastStop !== null) {
        const lastStation = stationOf(report.lastStop);
        // A station holds both directions' platforms, so without a destination only the exact platform tells them apart.
        if (destination !== null || report.lastPost === null) {
            const fromLastStop = await lastStopTrip(report, (stopId) => stationOfStop(stopId) === lastStation, candidates, timesOf, clock, endsAt);
            if (fromLastStop) return { ...fromLastStop.trip, rank: RANK.LAST_STOP + fromLastStop.gapMins };
        }
        // A halted vehicle at a terminus already names its next trip's destination, so the trip it just ended no longer fits.
        if (destination !== null && !report.speed) {
            const upcoming = runningTrips(schedule, lineTrips, clock, JIHLAVA_CONFIG.WAITING_TRIP_LEAD_MIN).filter(notTaken);
            const waiting = await waitingTrip((stopId) => stationOfStop(stopId) === lastStation, upcoming, timesOf, clock, endsAt, null);
            if (waiting) return { ...waiting.trip, rank: RANK.WAITING + waiting.offMins };
        }
        // The layer can name a terminus past the timetable's (a stretch the JDF leaves out); the exact platform keeps the direction.
        if (report.lastPost !== null) {
            const platform = `${report.lastStop}-${report.lastPost}`;
            const atPlatform = await lastStopTrip(report, (stopId) => stopId === platform, candidates, timesOf, clock, () => true);
            if (atPlatform) return { ...atPlatform.trip, rank: RANK.PLATFORM + atPlatform.gapMins };
        }
    }
    const nearest = await closestRunningTrip(
        { latitude: report.latitude, longitude: report.longitude, delaySecs: report.delaySecs },
        candidates,
        timesOf,
        clock,
        { marginSecs, maxDistanceM: JIHLAVA_CONFIG.RUNNING_TRIP_FIT_M },
        endsAt
    );
    return nearest ? { tripId: nearest.tripId, offsetMins: nearest.offsetMins, rank: RANK.POSITION + nearest.distanceM } : null;
}

/**
 * One trip per vehicle: where several are matched to the same trip, the surest match keeps it and the
 * others are matched again without it, surest first.
 */
export async function assignTrips<R>(
    reports: readonly R[],
    match: (report: R, taken: ReadonlySet<string>) => Promise<JihlavaTripMatch | null>
): Promise<(JihlavaTripMatch | null)[]> {
    const first = await Promise.all(reports.map(report => match(report, new Set())));
    const order = reports.map((_, i) => i).filter(i => first[i]).sort((a, b) => first[a]!.rank - first[b]!.rank);
    const taken = new Set<string>();
    const out: (JihlavaTripMatch | null)[] = reports.map(() => null);
    for (const i of order) {
        const own = first[i]!;
        const trip = taken.has(own.tripId) ? await match(reports[i]!, taken) : own;
        if (trip) taken.add(trip.tripId);
        out[i] = trip;
    }
    return out;
}

/** Whether a halted vehicle stands at the platform of its trip it reports as its last stop. */
export function isAtReportedStop(report: JihlavaVehicleReport, times: TripCalls | null): boolean {
    if (!times || report.speed !== 0 || report.lastStop === null || report.lastPost === null) return false;
    const platform = `${report.lastStop}-${report.lastPost}`;
    // A loop trip can call at the same platform twice.
    return times.stopIds.some((stopId, i) =>
        stopId === platform && distanceMeters(report.latitude, report.longitude, times.coords[i]![1], times.coords[i]![0]) <= JIHLAVA_CONFIG.AT_STOP_M);
}
