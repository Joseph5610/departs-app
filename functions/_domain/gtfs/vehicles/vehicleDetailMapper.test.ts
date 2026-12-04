import { describe, expect, it } from 'vitest';
import { mapVehicleDetail } from './vehicleDetailMapper';

describe('mapVehicleDetail', () => {
    // IDZK: Valašské Meziříčí's and Kroměříž's line 3 differ only by route id.
    it('sends the trip\'s route id, which the app joins line colours by', () => {
        const detail = mapVehicleDetail('t1', null, [], { name: '3', type: '3' }, 'mhd_valmez_3');
        expect(detail.route_id).toBe('mhd_valmez_3');
    });

    it('sends no route id for a trip whose route is unknown', () => {
        expect(mapVehicleDetail('t1', null, [], null, 'gone').route_id).toBeUndefined();
    });
});
