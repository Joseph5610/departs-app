import { describe, expect, it } from 'vitest';
import { getLocalClock, zonedLocalToEpochMs } from './time';

describe('getLocalClock', () => {
    // GTFS service days are local; just after local midnight the UTC date is still the previous day.
    it('reports the local service day and the one before across a month boundary', () => {
        const clock = getLocalClock('Europe/Prague', Date.parse('2026-10-31T23:30:00Z'));

        expect(clock).toMatchObject({ date: '20261101', previousDate: '20261031', secs: 30 * 60 });
    });
});

describe('zonedLocalToEpochMs', () => {
    it('resolves local wall-clock times on both sides of a DST change', () => {
        expect(zonedLocalToEpochMs('2026-10-24 12:00:00', 'Europe/Prague')).toBe(Date.parse('2026-10-24T10:00:00Z'));
        expect(zonedLocalToEpochMs('2026-10-26 12:00', 'Europe/Prague')).toBe(Date.parse('2026-10-26T11:00:00Z'));
    });

    it('rejects an unparseable timestamp', () => {
        expect(zonedLocalToEpochMs('26.10.2026 12:00', 'Europe/Prague')).toBeNull();
    });
});
