import { describe, it, expect } from 'vitest';
import { connectionOutlook, transferOutcome } from './index';

const connection = { departure_time: '14:10:00', delay: null, max_wait_s: 180, min_transfer_s: 60 };

// The onward trip covers the needed hold with its own delay first, then by waiting up to its limit past the timetable; under a minute is no wait.
describe('transferOutcome', () => {
    it('reads the hold against the onward delay and the wait limit', () => {
        expect(transferOutcome(-60, 0, 180)).toEqual({ kind: 'ok', holdS: 0 });
        expect(transferOutcome(120, 120, 180)).toEqual({ kind: 'ok', holdS: 0 });
        expect(transferOutcome(120, 60, 180)).toEqual({ kind: 'held', holdS: 60 });
        expect(transferOutcome(120, 90, 180)).toEqual({ kind: 'ok', holdS: 0 });
        expect(transferOutcome(45, 0, 180)).toEqual({ kind: 'ok', holdS: 0 });
        expect(transferOutcome(120, -60, 180)).toEqual({ kind: 'held', holdS: 120 });
        expect(transferOutcome(240, 0, 180)).toEqual({ kind: 'missed', holdS: 0 });
        expect(transferOutcome(400, 300, 180)).toEqual({ kind: 'missed', holdS: 0 });
        expect(transferOutcome(400, 450, 180)).toEqual({ kind: 'ok', holdS: 0 });
    });
});

describe('connectionOutlook', () => {
    it('stays scheduled without the viewed trip live delay', () => {
        expect(connectionOutlook({ ...connection, delay: 120 }, '14:05:00', null)).toEqual({ kind: 'scheduled', delayS: null, holdS: 0 });
    });

    it('adds the own delay and the transfer time to the arrival', () => {
        expect(connectionOutlook(connection, '14:05:00', 0)).toEqual({ kind: 'ok', delayS: null, holdS: 0 });
        expect(connectionOutlook({ ...connection, delay: 30 }, '14:05:00', 0)).toEqual({ kind: 'ok', delayS: 30, holdS: 0 });
        expect(connectionOutlook(connection, '14:05:00', 360)).toEqual({ kind: 'held', delayS: 120, holdS: 120 });
        expect(connectionOutlook({ ...connection, delay: 60 }, '14:05:00', 360)).toEqual({ kind: 'held', delayS: 120, holdS: 60 });
        expect(connectionOutlook({ ...connection, delay: 60 }, '14:05:00', 600)).toEqual({ kind: 'missed', delayS: 60, holdS: 0 });
    });

    it('compares across midnight the short way round', () => {
        expect(connectionOutlook({ ...connection, departure_time: '00:02:00' }, '24:00:00', 120)).toEqual({ kind: 'held', delayS: 60, holdS: 60 });
        expect(connectionOutlook({ ...connection, departure_time: '00:05:00' }, '23:58:00', 120)).toEqual({ kind: 'ok', delayS: null, holdS: 0 });
    });
});
