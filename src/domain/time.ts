import { DAY_S, addSecondsToTime, pad2, secondsOfDayIn, toClockTime, zoneOffsetMs } from '@shared/time';

/** `HH:MM` of a timetable time for display, with GTFS's 24+ hours wrapped to the clock. */
export const formatClock = (time: string | null | undefined): string => toClockTime(time).slice(0, 5);

/** `HH:MM` of a live time rounded to the nearest minute, so a delay past the half-minute badge tolerance moves the shown minute. */
export const formatExpectedClock = (time: string | null | undefined): string =>
    time ? formatClock(addSecondsToTime(time, 30)) : '';

/** Whether the local hour at `ms` falls in [from, to); a range with `from` after `to` wraps past midnight. */
export const isWithinLocalHours = (ms: number, timeZone: string, [from, to]: readonly [number, number]): boolean => {
    const hour = Math.floor(secondsOfDayIn(timeZone, ms) / 3600);
    return from <= to ? hour >= from && hour < to : hour >= from || hour < to;
};

/** Day of the week of `ms` in `timeZone`, 0 = Monday … 6 = Sunday. */
export const weekdayIn = (timeZone: string, ms: number): number => (new Date(ms + zoneOffsetMs(timeZone, ms)).getUTCDay() + 6) % 7;

/** 1 January 2024 was a Monday, so adding 0–6 days yields Monday–Sunday. */
const REFERENCE_MONDAY_MS = Date.UTC(2024, 0, 1);

/** Short weekday names in `locale`, Monday first, capitalized as on printed timetables. */
export const weekdayShortNames = (locale: string | undefined): string[] => {
    const format = new Intl.DateTimeFormat(locale, { weekday: 'short', timeZone: 'UTC' });
    return Array.from({ length: 7 }, (_, i) => {
        const name = format.format(REFERENCE_MONDAY_MS + i * DAY_S * 1000);
        return name.charAt(0).toUpperCase() + name.slice(1);
    });
};

/** Whole seconds elapsed from `thenMs` (epoch ms or an ISO time) to `nowMs`, never negative. */
export const secondsSince = (then: number | string, nowMs: number): number =>
    Math.max(0, Math.floor((nowMs - (typeof then === 'string' ? Date.parse(then) : then)) / 1000));

/** A calendar date (`2026-10-08`) in the locale's long form, e.g. (cs) "8. října 2026". */
export const formatDate = (isoDate: string, locale: string | undefined): string =>
    new Date(`${isoDate}T12:00:00Z`).toLocaleDateString(locale, { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });

/**
 * Formats a timestamp (ISO string or ms number) into a locale-aware date+time string.
 * Example (cs): "12. 7. 2026, 00:30". A value that is not a timestamp is returned as given.
 */
export const formatDateTime = (value: string | number, locale: string | undefined): string => {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return String(value);
    return date.toLocaleString(locale, {
        day: 'numeric',
        month: 'numeric',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        hourCycle: 'h23',
    });
};

const RELATIVE_UNITS: [Intl.RelativeTimeFormatUnit, number][] = [['year', 31_536_000], ['month', 2_592_000], ['day', 86_400], ['hour', 3600], ['minute', 60], ['second', 1]];

/** How long ago (or until) `iso` is, in its largest whole unit. Example (en): "5 minutes ago", "yesterday". */
export const formatTimeAgo = (iso: string, nowMs: number, locale: string | undefined): string => {
    const seconds = (Date.parse(iso) - nowMs) / 1000;
    const [unit, size] = RELATIVE_UNITS.find(([, s]) => Math.abs(seconds) >= s) ?? ['second', 1];
    return new Intl.RelativeTimeFormat(locale, { numeric: 'auto' }).format(Math.round(seconds / size), unit);
};

/**
 * When something upcoming starts, short and in `timeZone`: weekday, day and month, plus the time unless it
 * starts at midnight. Example (cs): "so 24. 10. 7:20", "po 19. 10.".
 */
export const formatStartDate = (iso: string, locale: string | undefined, timeZone: string): string => {
    const date = new Date(iso);
    if (Number.isNaN(date.getTime())) return iso;
    const atMidnight = secondsOfDayIn(timeZone, date.getTime()) < 60;
    return date.toLocaleString(locale, {
        timeZone,
        weekday: 'short',
        day: 'numeric',
        month: 'numeric',
        ...(atMidnight ? {} : { hour: 'numeric', minute: '2-digit', hourCycle: 'h23' as const }),
    });
};

/** Whole minutes from `nowMs` until `iso`, rounded down; zero or less once it is due. */
export const minutesUntil = (iso: string, nowMs: number): number => Math.floor((Date.parse(iso) - nowMs) / 60_000);

/** Whole minutes as the hours and minutes a duration reads in ("1 h 49 min"). */
export const splitMinutes = (total: number): { hours: number; minutes: number } => ({ hours: Math.floor(total / 60), minutes: total % 60 });

/** How a glanceable countdown reads: due now, in whole minutes, or (from `minutesLimit` away) as its clock time. */
export type MinutesCountdown = { kind: 'now' } | { kind: 'minutes'; minutes: number } | { kind: 'clock' };

export const minutesCountdown = (iso: string, nowMs: number, minutesLimit: number): MinutesCountdown => {
    const minutes = minutesUntil(iso, nowMs);
    if (minutes <= 0) return { kind: 'now' };
    return minutes < minutesLimit ? { kind: 'minutes', minutes } : { kind: 'clock' };
};

/** How a board's to-the-second countdown reads: due now, "M:SS" within the hour, hours and minutes beyond it. */
export type BoardCountdown =
    | { kind: 'now' }
    | { kind: 'seconds'; text: string }
    | { kind: 'hours'; hours: number; minutes: number };

export const boardCountdown = (iso: string, nowMs: number): BoardCountdown => {
    const secondsLeft = Math.trunc((Date.parse(iso) - nowMs) / 1000);
    if (secondsLeft <= 0) return { kind: 'now' };
    if (secondsLeft >= 3600) {
        return { kind: 'hours', ...splitMinutes(Math.floor(secondsLeft / 60)) };
    }
    return { kind: 'seconds', text: `${Math.floor(secondsLeft / 60)}:${pad2(secondsLeft % 60)}` };
};
