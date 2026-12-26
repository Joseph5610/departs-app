import { describe, expect, it } from 'vitest';
import type { VehicleCollection, VehicleFeature } from '@/types';
import { vehicle } from '@/test/factories';
import { monitorVehicles, vehicleModesOf } from './monitor';

const fleet = (...features: VehicleFeature[]): VehicleCollection => ({ type: 'FeatureCollection', features });
const ALL = { searchQuery: '', modeFilter: 'all' };

describe('monitorVehicles', () => {
    // PID and DÚK can both run a vehicle 7001; the list keys its rows on the id.
    it('keeps two networks\' vehicles of one number apart, the neighbour\'s with the network it opens in', () => {
        const { items, totalCount } = monitorVehicles(fleet(
            vehicle('t1', { vehicle_id: '7001', route_short_name: '20' }),
            vehicle('t1', { vehicle_id: '7001', route_short_name: '20', city_slug: 'duk' }),
        ), ALL);

        expect(items.map(i => [i.id, i.city])).toEqual([['7001-t1', undefined], ['duk:7001-t1', 'duk']]);
        expect(totalCount).toBe(2);
    });
});

describe('the search', () => {
    const search = (searchQuery: string) => monitorVehicles(fleet(
        vehicle('a', { vehicle_id: '1833', route_short_name: '9' }),
        vehicle('b', { vehicle_id: '7001', route_short_name: '12' }),
        vehicle('c', { vehicle_id: '7002', route_short_name: '1' }),
        vehicle('d', { vehicle_id: 'service-0-9218', route_short_name: '44' }),
        vehicle('e', { vehicle_id: '3642', route_short_name: '25' }),
    ), { ...ALL, searchQuery }).items.map(i => i.gtfsTripId);

    it('looks in lines and vehicle numbers at once, the line itself first', () => {
        expect(search('1')).toEqual(['c', 'b', 'a', 'd']);
    });

    it('finds a vehicle by the number riders see, not by the rest of its id', () => {
        expect(search('9218')).toEqual(['d']);
        expect(search('service')).toEqual([]);
    });
});

describe('a picked mode', () => {
    // Metro picked in PID, then DÚK picked, which has none.
    it('gives way to all vehicles in a network without it', () => {
        const { items, activeMode } = monitorVehicles(fleet(vehicle('a', { route_type: 'bus' })), { searchQuery: '', modeFilter: 'metro' });

        expect(activeMode).toBe('all');
        expect(items).toHaveLength(1);
    });
});

describe('vehicleModesOf', () => {
    it('offers the modes that run, metro first', () => {
        const { modeCounts } = monitorVehicles(fleet(
            vehicle('a', { route_type: 'bus' }),
            vehicle('b', { route_type: 'metro' }),
            vehicle('c', { route_type: 'tram', city_slug: 'idzk' }),
        ), ALL);

        expect(vehicleModesOf(modeCounts)).toEqual(['metro', 'tram', 'bus']);
    });
});
