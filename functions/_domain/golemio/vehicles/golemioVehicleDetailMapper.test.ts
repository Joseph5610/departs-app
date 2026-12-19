import { describe, expect, it } from 'vitest';
import { mapGolemioVehicleDetail } from './golemioVehicleDetailMapper';

describe('mapGolemioVehicleDetail', () => {
    it('keeps a delay Golemio does not send unknown, not on time', () => {
        expect(mapGolemioVehicleDetail({ gtfs_trip_id: 't1' }, 't1', null, true).delay).toBeNull();
    });

    it('reads the delay Golemio sends', () => {
        expect(mapGolemioVehicleDetail({ gtfs_trip_id: 't1', delay: 121 }, 't1', null, false).delay).toBe(121);
    });

    it('omits a run number Golemio does not send', () => {
        expect(mapGolemioVehicleDetail({ gtfs_trip_id: 't1' }, 't1', null, true).run_number).toBeUndefined();
    });
});
