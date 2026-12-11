import type { CityConfig } from '../../_core/cityConfig';
import { MEMORY_CACHE_TTL, getOrFetch } from '../../_core/feed/cacheManager';
import { currentBuild } from '../../_core/staticData';
import { isFields } from '../../_core/utils/fields';
import { DAY_MINS, type LocalClock } from '../../_core/utils/time';
import { GTFS_CONFIG } from './config';

/** `[start_mins, end_mins, dayFlags, routeIndex]`, plus `direction_id` for networks matched by schedule (Prešov). */
export type ScheduleTrip = [number, number, number, number] | [number, number, number, number, number];

/** `schedule/<HH>.json`: every trip a vehicle may be matched to during that hour (departs-data `buildScheduleFiles`). */
export interface Schedule {
    /** YYYYMMDD service days the `dayFlags` bitmasks refer to. */
    days: string[];
    /** Route ids, referenced by a trip's `routeIndex`. */
    routes: string[];
    trips: Record<string, ScheduleTrip>;
}

const isSchedule = (v: unknown): v is Schedule =>
    isFields(v) && Array.isArray(v.days) && Array.isArray(v.routes) && isFields(v.trips);

/** The trips a vehicle may be matched to at `clock`, from the hour's schedule file; null when it cannot be read. */
export async function getSchedule(city: CityConfig, clock: LocalClock): Promise<Schedule | null> {
    const hour = String(Math.floor(clock.mins / 60)).padStart(2, '0');
    const build = await currentBuild(city.slug);
    return getOrFetch<Schedule | null>(
        `${build.key}/schedule/${hour}`,
        MEMORY_CACHE_TTL.TWO_HOURS_MS,
        async () => {
            try {
                const res = await build.fetch(`schedule/${hour}.json`);
                if (!res.ok) {
                    console.error(`Failed to fetch schedule/${hour}.json for ${city.slug}: ${res.status}`);
                    return null;
                }
                const schedule: unknown = JSON.parse(await res.text());
                if (!isSchedule(schedule)) {
                    console.error(`Malformed schedule/${hour}.json for ${city.slug}`);
                    return null;
                }
                return schedule;
            } catch (e) {
                console.error(`Failed to fetch schedule/${hour}.json for ${city.slug}`, e);
                return null;
            }
        },
        (data) => !data
    );
}

/** The trip's route id; undefined for a trip without one or not in this hour's schedule. */
export function routeIdOf(schedule: Schedule, tripId: string): string | undefined {
    const trip = schedule.trips[tripId];
    return trip && trip[3] >= 0 ? schedule.routes[trip[3]] : undefined;
}

/**
 * Whether a vehicle may be on this trip at `mins`, today's service or yesterday's run past midnight:
 * the one rule every network matches by, so a vehicle reporting a trip hours from its timetable is not shown.
 */
export function isWithinMatchWindow(trip: readonly number[], mins: number, offsetMins?: number): boolean {
    if (offsetMins !== undefined) return fitsMatchWindow(trip, mins - offsetMins);
    return fitsMatchWindow(trip, mins) || fitsMatchWindow(trip, mins + DAY_MINS);
}

function fitsMatchWindow(trip: readonly number[], mins: number): boolean {
    const { BEFORE_MINS, AFTER_MINS } = GTFS_CONFIG.SCHEDULE_MATCH_WINDOW;
    return mins >= trip[0] - BEFORE_MINS && mins <= trip[1] + AFTER_MINS;
}

/**
 * Whether a vehicle is waiting to start its trip: it has not passed the first stop (where the feed says
 * which stop it reached) and the trip departs within the match window, though not in the last minute.
 */
export function isWaitingToStart(minsToStart: number, reachedStopSequence?: number | null): boolean {
    if (reachedStopSequence != null && reachedStopSequence > 1) return false;
    return minsToStart > 1 && minsToStart <= GTFS_CONFIG.SCHEDULE_MATCH_WINDOW.BEFORE_MINS;
}

/**
 * Resolves the bit representing `dayStr` within a schedule's or a trip bucket's `days`, or 0 when they
 * do not cover that day - in which case no trip matches.
 */
export function dayBit(file: { days: string[] }, dayStr: string): number {
    const idx = file.days.indexOf(dayStr);
    return idx < 0 ? 0 : 1 << idx;
}

/** Whether a trip operates on the day represented by `bit`. */
export function operatesOnDay(trip: readonly number[], bit: number): boolean {
    return flagsInclude(trip[2], bit);
}

/** Whether `dayFlags` include the day represented by `bit`; `-1` means no date restriction. */
export function flagsInclude(dayFlags: number, bit: number): boolean {
    return dayFlags === -1 || (dayFlags & bit) !== 0;
}

/** A trip placed on today's clock: `offsetMins` is added to its own times, -1440 for yesterday's run past midnight. */
export interface TripOnClock {
    tripId: string;
    offsetMins: number;
}

/** Those of `tripIds` the timetable runs today, or yesterday past midnight, within `marginMins` of now. */
export function runningTrips(schedule: Schedule, tripIds: Iterable<string>, clock: LocalClock, marginMins: number): TripOnClock[] {
    const out: TripOnClock[] = [];
    const days = [
        { bit: dayBit(schedule, clock.date), offsetMins: 0 },
        { bit: dayBit(schedule, clock.previousDate), offsetMins: -DAY_MINS },
    ];
    for (const tripId of tripIds) {
        const window = schedule.trips[tripId];
        if (!window) continue;
        for (const day of days) {
            if (!day.bit || !operatesOnDay(window, day.bit)) continue;
            if (clock.mins >= window[0] + day.offsetMins - marginMins && clock.mins <= window[1] + day.offsetMins + marginMins) {
                out.push({ tripId, offsetMins: day.offsetMins });
            }
        }
    }
    return out;
}
