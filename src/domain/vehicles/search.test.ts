import { describe, expect, it } from 'vitest';
import type { VehicleCollection } from '@/types';
import { vehicle } from '@/test/factories';
import { searchNetworkVehicles } from './search';

const fleet = (...features: ReturnType<typeof vehicle>[]): VehicleCollection => ({ type: 'FeatureCollection', features });
const found = (features: ReturnType<typeof vehicle>[]) => features.map(f => [f.properties.gtfs_trip_id, f.properties.city_slug]);

describe('searchNetworkVehicles', () => {
    const FAR: [number, number] = [14.03, 50.66];

    it('lists the region\'s vehicle first, then the neighbours\', each tagged with its network', () => {
        const own = fleet(vehicle('pid', { vehicle_id: 'service-3-163' }));
        const duk = fleet(vehicle('duk', { vehicle_id: '163', route_short_name: '802' }, FAR), vehicle('other', { vehicle_id: '164' }, FAR));

        expect(found(searchNetworkVehicles('163', own, [{ city: 'duk', vehicles: duk }]))).toEqual([['pid', undefined], ['duk', 'duk']]);
    });

    // PID and DÚK both report the regional lines between them.
    it('lists a vehicle both networks report once, as the region\'s', () => {
        const own = fleet(vehicle('pid', { vehicle_id: '163' }));
        const duk = fleet(vehicle('duk', { vehicle_id: '163' }));

        expect(found(searchNetworkVehicles('163', own, [{ city: 'duk', vehicles: duk }]))).toEqual([['pid', undefined]]);
    });

    // The networks can number one vehicle differently; the region's then does not answer the query.
    it('finds a vehicle by the number only the neighbour gives it', () => {
        const own = fleet(vehicle('pid', { vehicle_id: 'service-3-163' }));
        const duk = fleet(vehicle('duk', { vehicle_id: '4521' }));

        expect(found(searchNetworkVehicles('4521', own, [{ city: 'duk', vehicles: duk }]))).toEqual([['duk', 'duk']]);
    });

    it('finds a neighbour\'s vehicle while the region\'s own fleet is missing', () => {
        expect(found(searchNetworkVehicles('163', null, [{ city: 'duk', vehicles: fleet(vehicle('duk', { vehicle_id: '163' })) }]))).toEqual([['duk', 'duk']]);
    });
});
