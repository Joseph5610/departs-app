import { pad2, secondsOfDayIn, zoneOffsetMs } from '../../../shared/time';

export const DAY_MINS = 1440;

/** Formats the UTC calendar fields of `date` as YYYYMMDD. */
const formatYmd = (date: Date): string =>
    `${date.getUTCFullYear()}${pad2(date.getUTCMonth() + 1)}${pad2(date.getUTCDate())}`;

/** A city's local calendar day and time of day at one instant. */
export interface LocalClock {
    /** YYYYMMDD */
    date: string;
    /** YYYYMMDD of the day before `date`. */
    previousDate: string;
    /** Whole seconds since local midnight. */
    secs: number;
    /** `secs` in minutes, fractional. */
    mins: number;
}

/**
 * The local date and time of day in `timezone` at `atMs` (default now). The one place the backend
 * turns an instant into local time: GTFS timetables and service days are defined in local time.
 */
export function getLocalClock(timezone: string, atMs: number = Date.now()): LocalClock {
    // Shifting by the offset makes the UTC calendar fields read as the zone's local ones.
    const date = formatYmd(new Date(atMs + zoneOffsetMs(timezone, atMs)));
    const secs = secondsOfDayIn(timezone, atMs);
    return { date, previousDate: getPreviousDateString(date), secs, mins: secs / 60 };
}

/** YYYYMMDD of the day before `dayStr` (YYYYMMDD). */
export const getPreviousDateString = (dayStr: string): string =>
    formatYmd(new Date(Date.UTC(Number(dayStr.slice(0, 4)), Number(dayStr.slice(4, 6)) - 1, Number(dayStr.slice(6, 8)) - 1)));

/**
 * Converts a zone-less local wall-clock timestamp (`YYYY-MM-DD HH:MM:SS`) to epoch milliseconds.
 * Returns null if the timestamp cannot be parsed.
 */
export const zonedLocalToEpochMs = (local: string, timezone: string): number | null => {
    const m = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})(?::(\d{2}))?$/.exec(local.trim());
    if (!m) return null;

    const asUtc = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]), Number(m[4]), Number(m[5]), Number(m[6] ?? 0));
    // Resolving the offset at the shifted instant keeps this correct on either side of a DST change.
    return asUtc - zoneOffsetMs(timezone, asUtc - zoneOffsetMs(timezone, asUtc));
};

/** An instant as the ISO time the API sends; null stays null. */
export const isoOrNull = (ms: number | null): string | null => (ms === null ? null : new Date(ms).toISOString());
