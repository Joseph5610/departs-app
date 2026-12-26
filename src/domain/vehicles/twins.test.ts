import { describe, expect, it } from 'vitest';
import type { VehicleCollection } from '@/types';
import { vehicle } from '@/test/factories';
import { twinCandidates, withNeighbourVehicles, withoutTwinVehicles } from './twins';

const RADIUS_M = 4_000;
const AT: [number, number] = [14.25, 50.4];
/** A place `km` north of `AT`. */
const north = (km: number): [number, number] => [14.25, 50.4 + km / 111.2];
const collection = (...features: ReturnType<typeof vehicle>[]): VehicleCollection => ({ type: 'FeatureCollection', features });
const bus = (trip: string, line: string, at: [number, number], overrides: Parameters<typeof vehicle>[1] = {}) =>
    vehicle(trip, { route_short_name: line, route_type: 'bus', ...overrides }, at);
const trips = (c: VehicleCollection | null) => c?.features.map(f => f.properties.gtfs_trip_id);

describe('withoutTwinVehicles', () => {
    it('leaves out the other network\'s vehicle of a line the selected network shows', () => {
        expect(trips(withoutTwinVehicles(collection(bus('duk-1', '400', north(0.1))), collection(bus('pid-1', '400', AT)), RADIUS_M))).toEqual([]);
    });

    // Line 617: DÚK's position was minutes old, before a bend, so the one bus headed 100° and 5°.
    it('takes a lagging report for the same vehicle whatever its heading and delay', () => {
        const own = collection(bus('pid-1', '617', AT, { bearing: 100, delay: 132 }));
        expect(trips(withoutTwinVehicles(collection(bus('duk-1', '617', north(1.5), { bearing: 5, delay: 1800 })), own, RADIUS_M))).toEqual([]);
        expect(trips(withoutTwinVehicles(collection(bus('duk-1', '617', north(1.5), { bearing: null, delay: null })), own, RADIUS_M))).toEqual([]);
    });

    it('stands for one vehicle only, so another bus of the line passing it stays', () => {
        const other = collection(bus('passing', '400', north(1.4)), bus('duk-1', '400', north(0.2)));
        expect(trips(withoutTwinVehicles(other, collection(bus('pid-1', '400', AT)), RADIUS_M))).toEqual(['passing']);
    });

    it('pairs two buses passing each other each with its own report', () => {
        const own = collection(bus('pid-1', '400', AT), bus('pid-2', '400', north(1)));
        const other = collection(bus('duk-2', '400', north(0.9)), bus('duk-1', '400', north(0.3)));
        expect(trips(withoutTwinVehicles(other, own, RADIUS_M))).toEqual([]);
    });

    it('keeps a vehicle of another line or too far away', () => {
        const other = collection(bus('a', '415', AT), bus('b', '400', north(5)));
        expect(trips(withoutTwinVehicles(other, collection(bus('pid-1', '400', AT)), RADIUS_M))).toEqual(['a', 'b']);
    });

    it('returns the other network\'s collection itself when it holds no twin', () => {
        const other = collection(bus('a', '415', AT));
        expect(withoutTwinVehicles(other, collection(bus('pid-1', '400', AT)), RADIUS_M)).toBe(other);
    });
});

describe('withNeighbourVehicles', () => {
    it('draws a vehicle three networks report once', () => {
        const overlay = collection(bus('b-1', '400', north(0.1), { city_slug: 'b' }), bus('c-1', '400', north(0.2), { city_slug: 'c' }));
        expect(trips(withNeighbourVehicles(collection(bus('a-1', '400', AT)), overlay))).toEqual(['a-1']);
    });

    it('draws a vehicle only two neighbours report once', () => {
        const overlay = collection(bus('b-1', '400', AT, { city_slug: 'b' }), bus('c-1', '400', north(0.2), { city_slug: 'c' }));
        expect(trips(withNeighbourVehicles(null, overlay))).toEqual(['b-1']);
    });
});

describe('twinCandidates', () => {
    const own = bus('pid-1', '400', AT).properties;

    it('lists the other networks\' vehicles of the line, the nearest first and however far', () => {
        const fleets = [
            { city: 'duk', vehicles: collection(bus('far', '400', north(90)), bus('other-line', '415', AT), bus('near', '400', north(1))) },
            { city: 'idzk', vehicles: collection(bus('middle', '400', north(2))) },
        ];
        expect(twinCandidates(own, AT, fleets, 3).map(c => [c.city, c.tripId])).toEqual([['duk', 'near'], ['idzk', 'middle'], ['duk', 'far']]);
        expect(twinCandidates(own, AT, fleets, 1).map(c => c.tripId)).toEqual(['near']);
    });

    it('lists none without a position', () => {
        expect(twinCandidates(own, undefined, [{ city: 'duk', vehicles: collection(bus('near', '400', AT)) }], 3)).toEqual([]);
    });
});
