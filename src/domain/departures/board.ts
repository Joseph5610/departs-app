import { isWithinLocalHours } from '@/domain/time';
import type { Departure } from '@/types';
import { BOARD_CONFIG } from '@/config/ui';
import { DEPARTURES_CONFIG } from '@/config/transit';
import { boardingPlace } from './status';
import { lineCityOf, lineFilterKey } from './lines';

/** The board's departures after the line and vehicle filters; `byAirConditioning` and `byAccessibility` say which vehicle filters apply here. */
export const filterDepartures = (departures: Departure[], selectedLine: string | null, requireAirConditioned: boolean, requireWheelchairAccessible: boolean) => {
    const hasAirConditioningData = departures.some(dep => dep.is_air_conditioned === true);
    const hasAccessibilityData = departures.some(dep => dep.is_wheelchair_accessible === true);
    const hasRequestStop = departures.some(dep => dep.is_request_stop === true);

    let filtered = departures;
    if (selectedLine) {
        const wanted = selectedLine.toUpperCase();
        filtered = filtered.filter(dep => lineFilterKey(String(dep.line), lineCityOf(dep)).toUpperCase() === wanted);
    }
    // Ignore a persistent vehicle filter at stops without its data, so the board never goes empty unexpectedly.
    const byAirConditioning = requireAirConditioned && hasAirConditioningData;
    const byAccessibility = requireWheelchairAccessible && hasAccessibilityData;
    if (byAirConditioning) {
        filtered = filtered.filter(dep => dep.is_air_conditioned === true);
    }
    if (byAccessibility) {
        filtered = filtered.filter(dep => dep.is_wheelchair_accessible === true);
    }
    return { filtered, byAirConditioning, byAccessibility, hasAirConditioningData, hasAccessibilityData, hasRequestStop };
};

/** Whether an empty board at a metro station is explained by the metro's closed hours `[from, to)`, in the city's zone. */
export const isMetroClosed = (nowMs: number, timeZone: string, metroClosedHours: [number, number] | null): boolean => {
    return !!metroClosedHours && isWithinLocalHours(nowMs, timeZone, metroClosedHours);
};

/** Departures in expected-time order, as a new array. */
export const sortByExpectedTime = (departures: Departure[]): Departure[] =>
    [...departures].sort((a, b) => Date.parse(a.timestamp || a.scheduled) - Date.parse(b.timestamp || b.scheduled));

/** The next `count` departures by expected time, optionally without cancelled ones. */
export const nextDepartures = (departures: Departure[], count: number, excludeCanceled = false): Departure[] =>
    sortByExpectedTime(excludeCanceled ? departures.filter(dep => !dep.isCanceled) : departures).slice(0, count);

/** The next `count` departures a stop's board still lists at `now`: not cancelled, nor gone longer than the board keeps them. */
export const upcomingDepartures = (departures: Departure[], now: number, count: number): Departure[] =>
    nextDepartures(departures.filter(dep => Date.parse(dep.timestamp) >= now - DEPARTURES_CONFIG.PAST_GRACE_MS), count, true);

/** Departures still catchable after a walk of `walkMins` minutes; all of them without a walk. */
export const catchableDepartures = (departures: Departure[], now: number, walkMins: number): Departure[] =>
    walkMins > 0 ? departures.filter(d => Date.parse(d.timestamp) - now >= walkMins * 60_000) : departures;

/** A requested walk in minutes if it is one the board offers, else 0 (no walk). */
export const offeredWalkMins = (minutes: number): number =>
    BOARD_CONFIG.WALK_OPTIONS_MIN.some(option => option === minutes) ? minutes : 0;

/** Whole minutes left to set out for `dep` after a walk of `walkMins`, 0 or less once it is time; null without a walk or when cancelled. */
export const leaveInMinutes = (dep: Pick<Departure, 'timestamp' | 'isCanceled'>, now: number, walkMins: number): number | null =>
    walkMins === 0 || dep.isCanceled ? null : Math.floor((Math.floor((Date.parse(dep.timestamp) - now) / 1000) - walkMins * 60) / 60);

/** A departure's platform worth naming on a stop's board: not a metro track (shown as a circle) nor the board's own platform. */
export const otherPlatform = (dep: Pick<Departure, 'type' | 'platform'>, boardPlatform?: string): string | null =>
    !boardingPlace(dep).track && dep.platform && dep.platform !== boardPlatform ? dep.platform : null;

/** A pinned line's next departures in its direction. */
export const nextDeparturesOf = (departures: Departure[], line: string, headsign: string, count: number): Departure[] =>
    nextDepartures(departures.filter(dep => dep.line === line && dep.headsign === headsign), count);

/** A line and direction at a stop with its next departures, soonest first. */
export interface DirectionDepartures {
    line: string;
    headsign: string;
    departures: Departure[];
}

/**
 * A stop's directions for a glance, `perLine` departures each: given pinned `lines`, those in pin order (one with
 * nothing coming keeps its place, empty); otherwise the `count` directions leaving soonest.
 */
export const nextByDirection = (
    departures: Departure[],
    lines: readonly { line: string; headsign: string }[] | null,
    count: number,
    perLine: number,
): DirectionDepartures[] => {
    const byKey = new Map<string, DirectionDepartures>();
    for (const dep of nextDepartures(departures, departures.length, true)) {
        const key = `${dep.line}|${dep.headsign}`;
        const entry = byKey.get(key);
        if (!entry) byKey.set(key, { line: String(dep.line), headsign: dep.headsign, departures: [dep] });
        else if (entry.departures.length < perLine) entry.departures.push(dep);
    }
    if (!lines) return [...byKey.values()].slice(0, count);
    return lines.slice(0, count).map(fav => byKey.get(`${fav.line}|${fav.headsign}`) ?? { line: fav.line, headsign: fav.headsign, departures: [] });
};

/**
 * Exactly `count` departure slots for a fixed-height glance where there are enough: one per direction first,
 * then each direction's later departures, each kept under its direction. A pinned line with nothing coming
 * keeps one empty slot.
 */
export const glanceDirections = (
    departures: Departure[],
    lines: readonly { line: string; headsign: string }[] | null,
    count: number,
): DirectionDepartures[] => {
    const directions = nextByDirection(departures, lines, count, count);
    const taken = directions.map(dir => Math.min(1, dir.departures.length));
    let left = count - directions.length;
    for (let depth = 1; depth < count && left > 0; depth++) {
        directions.forEach((dir, i) => {
            if (left > 0 && dir.departures.length > depth) { taken[i]++; left--; }
        });
    }
    return directions.map((dir, i) => ({ ...dir, departures: dir.departures.slice(0, taken[i]) }));
};

/**
 * A multi-stop response split back per stop: by the `stopId` each departure was requested under, or, given
 * `requestOf` (each stop's request id), per stop, several stops asked for under one request sharing its departures.
 */
export const departuresByStop = (departures: Departure[], requestOf?: ReadonlyMap<string, string>): Map<string, Departure[]> => {
    const byStop = new Map<string, Departure[]>();
    for (const dep of departures) {
        if (!dep.stopId) continue;
        const list = byStop.get(dep.stopId);
        if (list) list.push(dep);
        else byStop.set(dep.stopId, [dep]);
    }
    if (!requestOf) return byStop;
    const byOwnId = new Map<string, Departure[]>();
    for (const [id, request] of requestOf) {
        const deps = byStop.get(request);
        if (deps) byOwnId.set(id, deps);
    }
    return byOwnId;
};
