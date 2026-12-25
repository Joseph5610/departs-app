import { describe, expect, it } from 'vitest';
import { indexStopTimes, tripTimesOf } from './stopTimes';

const row = [0, 830, 0, 1, 4, 1, 0, 5, 0];
const file = { stops: ['A', 'B'], coords: [[16.6, 49.2], [16.62, 49.2]] as [number, number][], trips: { array: row, text: JSON.stringify(row), empty: [] } };
const index = indexStopTimes(file);

describe('tripTimesOf', () => {
    // A 13:50, B 13:54–13:55, A again 14:00.
    it('adds each call to the previous departure', () => {
        expect(tripTimesOf(index, 'array')).toEqual({
            stopIds: ['A', 'B', 'A'],
            coords: [[16.6, 49.2], [16.62, 49.2], [16.6, 49.2]],
            arrivalSecs: [830 * 60, 834 * 60, 840 * 60],
            departureSecs: [830 * 60, 835 * 60, 840 * 60],
        });
    });

    it('reads a trip stored as text like one stored as an array', () => {
        expect(tripTimesOf(index, 'text')).toEqual(tripTimesOf(index, 'array'));
    });

    it('has nothing for a trip the hour does not list, or lists without calls', () => {
        expect(tripTimesOf(index, 'other')).toBeUndefined();
        expect(tripTimesOf(index, 'toString')).toBeUndefined();
        expect(tripTimesOf(index, 'empty')).toBeUndefined();
    });
});
