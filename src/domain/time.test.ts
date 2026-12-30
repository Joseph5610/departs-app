import { describe, expect, it } from 'vitest';
import { boardCountdown, secondsSince, formatExpectedClock, formatTimeAgo, formatStartDate, formatTimetableClock, isWithinLocalHours, minutesCountdown, secondsOfDayIn, splitMinutes, weekdayIn } from './time';

// Board times follow the city's zone, so they agree with its trips' timetable times on any device.
describe('formatTimetableClock', () => {
    it('shows an instant in the given city zone, across the end of summer time', () => {
        expect(formatTimetableClock('2026-10-07T12:05:00Z', 'Europe/Prague')).toBe('14:05');
        expect(formatTimetableClock('2026-10-25T01:30:00Z', 'Europe/Prague')).toBe('02:30');
        expect(formatTimetableClock('2026-10-07T14:05:00+02:00', 'Europe/Prague')).toBe('14:05');
        expect(formatTimetableClock('2026-10-07T12:05:00Z', 'America/New_York')).toBe('08:05');
    });
});

// A delay past the 30 s badge tolerance must move the shown minute, or a late stop reads as on time.
describe('formatExpectedClock', () => {
    it('rounds a live time to the nearest minute, across midnight', () => {
        expect(formatExpectedClock('23:58:29')).toBe('23:58');
        expect(formatExpectedClock('23:58:31')).toBe('23:59');
        expect(formatExpectedClock('23:59:45')).toBe('00:00');
        expect(formatExpectedClock(undefined)).toBe('');
    });
});

describe('minutesCountdown', () => {
    const now = Date.parse('2026-10-09T12:00:00Z');
    const at = (seconds: number) => new Date(now + seconds * 1000).toISOString();

    // Glanceable countdowns never look like clock times: minutes below the limit, the clock time after.
    it('reads due departures as now, the next hour in whole minutes, later ones by the clock', () => {
        expect(minutesCountdown(at(-30), now, 60)).toEqual({ kind: 'now' });
        expect(minutesCountdown(at(59), now, 60)).toEqual({ kind: 'now' });
        expect(minutesCountdown(at(60), now, 60)).toEqual({ kind: 'minutes', minutes: 1 });
        expect(minutesCountdown(at(59 * 60 + 59), now, 60)).toEqual({ kind: 'minutes', minutes: 59 });
        expect(minutesCountdown(at(60 * 60), now, 60)).toEqual({ kind: 'clock' });
    });
});

describe('boardCountdown', () => {
    const now = Date.parse('2026-10-09T12:00:00Z');
    const at = (seconds: number) => new Date(now + seconds * 1000).toISOString();

    it('ticks M:SS within the hour, then hours and minutes, never a clock-like time', () => {
        expect(boardCountdown(at(0), now)).toEqual({ kind: 'now' });
        expect(boardCountdown(at(249), now)).toEqual({ kind: 'seconds', text: '4:09' });
        expect(boardCountdown(at(3599), now)).toEqual({ kind: 'seconds', text: '59:59' });
        expect(boardCountdown(at(3600), now)).toEqual({ kind: 'hours', hours: 1, minutes: 0 });
        expect(boardCountdown(at(4320), now)).toEqual({ kind: 'hours', hours: 1, minutes: 12 });
    });
});

describe('splitMinutes', () => {
    it('counts hours from a full hour on', () => {
        expect(splitMinutes(59)).toEqual({ hours: 0, minutes: 59 });
        expect(splitMinutes(60)).toEqual({ hours: 1, minutes: 0 });
        expect(splitMinutes(109)).toEqual({ hours: 1, minutes: 49 });
    });
});

describe('secondsSince', () => {
    const now = Date.parse('2026-10-09T12:00:00Z');

    it('counts whole seconds from an epoch or ISO time, never below zero', () => {
        expect(secondsSince(now - 61_900, now)).toBe(61);
        expect(secondsSince('2026-10-09T11:59:30Z', now)).toBe(30);
        expect(secondsSince(now + 5000, now)).toBe(0);
    });
});

describe('isWithinLocalHours', () => {
    const at = (iso: string) => Date.parse(iso);

    // Night lines run from late evening past midnight; the range must wrap.
    it('wraps a range past midnight, in the city time zone', () => {
        expect(isWithinLocalHours(at('2026-10-16T21:30:00Z'), 'Europe/Prague', [22, 5])).toBe(true);
        expect(isWithinLocalHours(at('2026-10-16T02:00:00Z'), 'Europe/Prague', [22, 5])).toBe(true);
        expect(isWithinLocalHours(at('2026-10-16T12:00:00Z'), 'Europe/Prague', [22, 5])).toBe(false);
    });

    it('reads a plain range without wrapping', () => {
        expect(isWithinLocalHours(at('2026-10-16T23:30:00Z'), 'Europe/Prague', [0, 5])).toBe(true);
        expect(isWithinLocalHours(at('2026-10-16T04:00:00Z'), 'Europe/Prague', [0, 5])).toBe(false);
    });
});

describe('formatStartDate', () => {
    // A start is read in the city's zone: 22:00 UTC is already Monday midnight in Prague.
    it('reads the date in the city zone and leaves out a midnight time', () => {
        expect(formatStartDate('2026-10-18T22:00:00Z', 'cs', 'Europe/Prague')).toBe('po 19. 10.');
    });

    it('shows the time of a start during the day', () => {
        expect(formatStartDate('2026-10-24T05:20:00Z', 'cs', 'Europe/Prague')).toBe('so 24. 10. 7:20');
    });
});

describe('formatTimeAgo', () => {
    const now = Date.parse('2026-10-24T12:00:00Z');

    it('reads in the largest whole unit', () => {
        expect(formatTimeAgo('2026-10-24T11:55:00Z', now, 'en')).toBe('5 minutes ago');
        expect(formatTimeAgo('2026-10-24T09:00:00Z', now, 'en')).toBe('3 hours ago');
        expect(formatTimeAgo('2026-10-23T12:00:00Z', now, 'en')).toBe('yesterday');
    });

    it('reads seconds under a minute', () => {
        expect(formatTimeAgo('2026-10-24T11:59:30Z', now, 'en')).toBe('30 seconds ago');
    });
});

describe('weekdayIn', () => {
    // 2026-12-20 is a Sunday; Prague is an hour ahead of UTC in winter.
    it('turns the day at the city midnight, not the UTC one', () => {
        expect(weekdayIn('Europe/Prague', Date.parse('2026-12-20T22:59:00Z'))).toBe(6);
        expect(weekdayIn('Europe/Prague', Date.parse('2026-12-20T23:00:00Z'))).toBe(0);
    });
});

describe('secondsOfDayIn', () => {
    it('matches the zone wall clock every hour of a year with both DST changes', () => {
        const intl = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Prague', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' });
        const mismatches: string[] = [];
        for (let t = Date.UTC(2026, 0, 1, 0, 17, 5); t < Date.UTC(2027, 0, 1); t += 3_600_000) {
            const [h, m, s] = intl.format(t).split(':').map(Number);
            if (secondsOfDayIn('Europe/Prague', t) !== h * 3600 + m * 60 + s) mismatches.push(new Date(t).toISOString());
        }
        expect(mismatches).toEqual([]);
    });
});
