import { describe, expect, it } from 'vitest';
import type { Station } from '../../../_feeds/gtfs/types';
import { mapVehicleDetail } from './vehicleDetailMapper';

const station = (sequence: number, time: string): Station => ({
    id: `s${sequence}`, name: `Stop ${sequence}`, sequence, arrival_time: time, departure_time: time,
    coordinates: [17.6, 49.2], is_wheelchair_accessible: null, zone_id: null,
});

describe('mapVehicleDetail', () => {
    // IDZK: Valašské Meziříčí's and Kroměříž's line 3 differ only by route id.
    it('sends the trip\'s route id, which the app joins line colours by', () => {
        const detail = mapVehicleDetail('t1', null, [], { name: '3', type: 'bus' }, 'mhd_valmez_3');
        expect(detail.route_id).toBe('mhd_valmez_3');
    });

    it('sends no route id for a trip whose route is unknown', () => {
        expect(mapVehicleDetail('t1', null, [], null, 'gone').route_id).toBeUndefined();
    });

    it('gives a timetable-only trip no expected times, which only live data can tell', () => {
        const props = mapVehicleDetail('t1', null, [station(1, '24:10:00')], null, undefined).stop_times!.features[0].properties;
        expect(props).toMatchObject({ arrival_time: '00:10:00', departure_time: '00:10:00' });
        expect(props).not.toHaveProperty('realtime_arrival_time');
        expect(props).not.toHaveProperty('realtime_departure_time');
    });

    it('names no vehicle registration for a trip without a vehicle', () => {
        expect(mapVehicleDetail('t1', null, [], null, undefined).vehicle_descriptor?.vehicle_registration_number).toBeUndefined();
    });
});
