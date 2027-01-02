import { describe, expect, it } from 'vitest';
import { HOUR_MS, addSecondsToTime, clockTimeIn, secondsOfDayIn, toClockTime, wrapDaySeconds } from './time';

const intlTime = (atMs: number, timeZone: string) =>
    new Intl.DateTimeFormat('en-GB', { timeZone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(atMs));

// EU summer time is hand-rolled to spare the Worker Intl's cold-start CPU; Intl is the reference it must match.
describe('EU central time without Intl', () => {
    it.each(['Europe/Prague', 'Europe/Bratislava'])('matches Intl every hour of 2026 and 2027 in %s', (zone) => {
        const mismatches: string[] = [];
        for (let t = Date.UTC(2026, 0, 1); t < Date.UTC(2028, 0, 1); t += HOUR_MS) {
            if (clockTimeIn(zone, t) !== intlTime(t, zone)) mismatches.push(new Date(t).toISOString());
        }
        expect(mismatches).toEqual([]);
    });

    // 2026-10-25 01:00 UTC: 03:00 CEST becomes 02:00 CET.
    it('switches back to winter time on the last Sunday of October', () => {
        expect(clockTimeIn('Europe/Prague', Date.parse('2026-10-25T00:59:00Z'))).toBe('02:59');
        expect(clockTimeIn('Europe/Prague', Date.parse('2026-10-25T01:00:00Z'))).toBe('02:00');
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

describe('GTFS time of day', () => {
    it('wraps delays past midnight onto the clock', () => {
        expect(addSecondsToTime('23:58:30', 120)).toBe('00:00:30');
        expect(addSecondsToTime('00:00:30', -60)).toBe('23:59:30');
    });

    it('compares times either side of midnight as close together', () => {
        expect(wrapDaySeconds(23 * 3600)).toBe(-3600);
        expect(wrapDaySeconds(-23 * 3600)).toBe(3600);
    });
});

// Board times follow the city's zone, so they agree with its trips' timetable times on any device.
describe('clockTimeIn', () => {
    it('shows an instant in the given city zone, across the end of summer time', () => {
        expect(clockTimeIn('Europe/Prague', Date.parse('2026-10-07T12:05:00Z'))).toBe('14:05');
        expect(clockTimeIn('Europe/Prague', Date.parse('2026-10-25T01:30:00Z'))).toBe('02:30');
        expect(clockTimeIn('Europe/Prague', Date.parse('2026-10-07T14:05:00+02:00'))).toBe('14:05');
        expect(clockTimeIn('America/New_York', Date.parse('2026-10-07T12:05:00Z'))).toBe('08:05');
    });
});

// GTFS times run past 24:00 for trips after midnight; the board shows them on the clock.
describe('toClockTime', () => {
    it('wraps past-midnight hours onto the clock', () => {
        expect(toClockTime('25:10:00')).toBe('01:10:00');
    });
});
