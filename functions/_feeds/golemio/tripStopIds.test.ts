import { describe, expect, it } from 'vitest';
import { readTripStopIds } from './tripStopIds';

describe('readTripStopIds', () => {
    it('maps each stop sequence to its stop id', () => {
        expect(readTripStopIds({ stop_times: [{ stop_id: 'U1Z1', stop_sequence: 1 }, { stop_id: 'U2Z1', stop_sequence: 2 }] }))
            .toEqual(new Map([[1, 'U1Z1'], [2, 'U2Z1']]));
    });

    it('rejects the trip when any stop time is unreadable', () => {
        expect(readTripStopIds({ stop_times: [{ stop_id: 'U1Z1', stop_sequence: 1 }, { stop_id: 'U2Z1', stop_sequence: '2' }] })).toBeNull();
        expect(readTripStopIds({ stop_times: null })).toBeNull();
    });
});
