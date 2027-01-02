/** GTFS time of day and city time zones, as both the app and the server read them. */

/** Seconds in a day. */
export const DAY_S = 86_400;
export const MINUTE_MS = 60_000;
export const HOUR_MS = 60 * MINUTE_MS;
export const DAY_MS = 24 * HOUR_MS;
const HALF_DAY_S = DAY_S / 2;

/** A number as two digits, as clock times and calendar dates write it. */
export const pad2 = (n: number) => String(n).padStart(2, '0');

/** Seconds since midnight of an `HH:MM[:SS]` time; GTFS times past midnight run beyond 24 hours. */
export const timeToSeconds = (time: string): number => {
    const [h, m, s] = time.split(':').map(Number);
    return (h || 0) * 3600 + (m || 0) * 60 + (s || 0);
};

/** Seconds of a service day as `HH:MM:SS`, hours past 24 kept as GTFS writes them. */
export const formatGtfsTime = (seconds: number): string =>
    `${pad2(Math.floor(seconds / 3600))}:${pad2(Math.floor((seconds % 3600) / 60))}:${pad2(seconds % 60)}`;

/** A difference of two times of day taken the short way round midnight, within ±12 hours. */
export const wrapDaySeconds = (diff: number): number => {
    if (diff < -HALF_DAY_S) return diff + DAY_S;
    if (diff > HALF_DAY_S) return diff - DAY_S;
    return diff;
};

/** How late the time of day `actual` is against `scheduled`, in seconds, across midnight. */
export const timeDifferenceSecs = (actual: string, scheduled: string): number => wrapDaySeconds(timeToSeconds(actual) - timeToSeconds(scheduled));

/** A GTFS time past midnight (`25:10:00`) wrapped onto the clock (`01:10:00`); '' without one. */
export const toClockTime = (time: string | null | undefined): string => {
    if (!time) return '';
    const [hours, ...rest] = time.split(':');
    return rest.length === 0 ? time : [pad2(parseInt(hours, 10) % 24), ...rest].join(':');
};

/** An `HH:MM:SS` time moved by `seconds` and wrapped onto the clock, GTFS's 24+ hours included; '' stays ''. */
export const addSecondsToTime = (time: string, seconds: number): string => {
    if (!time) return '';
    let total = timeToSeconds(time) + seconds;
    if (total < 0) total += DAY_S;
    return `${pad2(Math.floor(total / 3600) % 24)}:${pad2(Math.floor((total % 3600) / 60))}:${pad2(Math.floor(total % 60))}`;
};

/**
 * Zones on Central European Time with EU summer time. Their offset is computed rather than read from
 * `Intl`, whose first use loads the timezone database at a CPU cost a cold Worker cannot afford.
 */
const EU_CENTRAL_ZONES = new Set(['Europe/Prague', 'Europe/Bratislava']);

/** 01:00 UTC on the last Sunday of `month` (0-based), when EU summer time starts or ends. */
const euTransitionMs = (year: number, month: number): number => {
    const lastDay = Date.UTC(year, month + 1, 0, 1);
    return lastDay - new Date(lastDay).getUTCDay() * DAY_MS;
};

const euCentralOffsetMs = (atMs: number): number => {
    const year = new Date(atMs).getUTCFullYear();
    const isSummer = atMs >= euTransitionMs(year, 2) && atMs < euTransitionMs(year, 9);
    return (isSummer ? 2 : 1) * HOUR_MS;
};

const offsetFormatters = new Map<string, Intl.DateTimeFormat>();
const offsetCache = new Map<string, { hourBucket: number; offsetMs: number }>();

/** The zone's offset from UTC at `atMs`, in milliseconds (7 200 000 in Prague's summer). */
export const zoneOffsetMs = (timezone: string, atMs: number): number => {
    if (EU_CENTRAL_ZONES.has(timezone)) return euCentralOffsetMs(atMs);

    // Keyed on the UTC hour, not a rolling window — a rolling one is bounded only in the future, so an
    // earlier instant would reuse a later one's offset. DST shifts land on UTC hour boundaries.
    const hourBucket = Math.floor(atMs / HOUR_MS);
    const cached = offsetCache.get(timezone);
    if (cached && cached.hourBucket === hourBucket) return cached.offsetMs;

    let formatter = offsetFormatters.get(timezone);
    if (!formatter) {
        formatter = new Intl.DateTimeFormat('en-US', { timeZone: timezone, timeZoneName: 'longOffset' });
        offsetFormatters.set(timezone, formatter);
    }

    const name = formatter.formatToParts(new Date(atMs)).find(p => p.type === 'timeZoneName')?.value ?? '';
    const parsed = /GMT([+-])(\d{2}):(\d{2})/.exec(name);
    const offsetMs = parsed
        ? (parsed[1] === '-' ? -1 : 1) * (Number(parsed[2]) * HOUR_MS + Number(parsed[3]) * MINUTE_MS)
        : 0;

    offsetCache.set(timezone, { hourBucket, offsetMs });
    return offsetMs;
};

/** Seconds since midnight of `atMs` in `timezone`, the zone timetables are written in. */
export const secondsOfDayIn = (timezone: string, atMs: number): number => {
    const local = atMs + zoneOffsetMs(timezone, atMs);
    return Math.floor((((local % DAY_MS) + DAY_MS) % DAY_MS) / 1000);
};

/** `HH:MM` of `atMs` on the clock of `timezone`. */
export const clockTimeIn = (timezone: string, atMs: number): string => {
    // Shifting by the offset makes the UTC fields read as the zone's local ones.
    const local = new Date(atMs + zoneOffsetMs(timezone, atMs));
    return `${pad2(local.getUTCHours())}:${pad2(local.getUTCMinutes())}`;
};
