import { describe, expect, it } from 'vitest';
import { listOf } from './fields';

describe('listOf', () => {
    it('reads the list under the key', () => {
        expect(listOf({ VehicleList: [1, 2] }, 'VehicleList')).toEqual([1, 2]);
    });

    it('reads a missing or null list as empty', () => {
        expect(listOf({}, 'VehicleList')).toEqual([]);
        expect(listOf({ VehicleList: null }, 'VehicleList')).toEqual([]);
    });

    it('rejects an envelope that is not an object, or a field that is not a list', () => {
        expect(listOf(null, 'VehicleList')).toBeNull();
        expect(listOf([[1]], 'VehicleList')).toBeNull();
        expect(listOf({ VehicleList: {} }, 'VehicleList')).toBeNull();
    });
});
