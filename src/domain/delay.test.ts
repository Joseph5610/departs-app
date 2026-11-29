import { describe, expect, it } from 'vitest';
import { delayMinutes, stopClock } from './delay';

describe('stopClock', () => {
    it('shows the timetable time alone without live data', () => {
        expect(stopClock({ scheduledTime: '16:26:00', realtimeTime: '16:26:00', hasRealtime: false }))
            .toEqual({ scheduled: '16:26', expected: null, status: null });
    });

    it('strikes the timetable time and calls a moved stop late', () => {
        expect(stopClock({ scheduledTime: '16:26:00', realtimeTime: '16:29:00', hasRealtime: true }))
            .toEqual({ scheduled: '16:26', expected: '16:29', status: 'late' });
    });

    it('calls a stop reached ahead of time early', () => {
        expect(stopClock({ scheduledTime: '16:26:00', realtimeTime: '16:24:00', hasRealtime: true }))
            .toMatchObject({ expected: '16:24', status: 'early' });
    });

    it('keeps one time when live data rounds to the same minute', () => {
        expect(stopClock({ scheduledTime: '16:26:00', realtimeTime: '16:26:10', hasRealtime: true }))
            .toEqual({ scheduled: '16:26', expected: null, status: 'onTime' });
    });

    it('wraps a stop past midnight', () => {
        expect(stopClock({ scheduledTime: '23:59:00', realtimeTime: '24:02:00', hasRealtime: true }))
            .toEqual({ scheduled: '23:59', expected: '00:02', status: 'late' });
    });
});

describe('delayMinutes', () => {
    it('rounds to whole minutes either way and never shows zero', () => {
        expect(delayMinutes(150)).toBe(3);
        expect(delayMinutes(-150)).toBe(3);
        expect(delayMinutes(20)).toBe(1);
    });
});
