import { describe, expect, it } from 'vitest';
import { readVehiclePositionsPayload } from './vehicles';
import { readDepartureBoards } from './departures';

describe('Golemio envelopes', () => {
    it('reads the positions list, a missing one included', () => {
        expect(readVehiclePositionsPayload({ type: 'FeatureCollection', features: [{}] })).toEqual({ features: [{}] });
        expect(readVehiclePositionsPayload({})).toEqual({ features: undefined });
    });

    it('rejects positions without an object or a features list', () => {
        expect(readVehiclePositionsPayload([])).toBeNull();
        expect(readVehiclePositionsPayload({ features: {} })).toBeNull();
    });

    it('accepts departure boards only as a list of lists', () => {
        expect(readDepartureBoards([[{ a: 1 }], []])).toEqual([[{ a: 1 }], []]);
        expect(readDepartureBoards([[], {}])).toBeNull();
        expect(readDepartureBoards({})).toBeNull();
    });
});
