import { describe, expect, it } from 'vitest';
import type { VehicleCollection } from '@/types';
import { vehicle } from '@/test/factories';
import { replacedTwinTripId, twinVehicleOf, withoutTwinVehicles } from './twins';

const RULE = { nearM: 300, radiusM: 2_000, maxDelayGapS: 180, maxBearingGapDeg: 90 };
const AT: [number, number] = [14.25, 50.4];
/** About 110 m north of `AT`. */
const NEAR: [number, number] = [14.25, 50.401];
/** About 1.1 km north of `AT`. */
const LAGGING: [number, number] = [14.25, 50.41];
/** About 2.2 km north of `AT`. */
const FAR: [number, number] = [14.25, 50.42];
const collection = (...features: ReturnType<typeof vehicle>[]): VehicleCollection => ({ type: 'FeatureCollection', features });
const bus = (trip: string, line: string, at: [number, number], delay: number | null = 60, bearing: number | null = null) =>
    vehicle(trip, { route_short_name: line, route_type: 'bus', delay, bearing }, at);

describe('withoutTwinVehicles', () => {
    // PID and DÚK both report the regional lines between them.
    it('leaves out the other network\'s vehicle of the same line near one the selected network shows', () => {
        const own = collection(bus('pid-1', '400', AT));
        expect(withoutTwinVehicles(collection(bus('duk-1', '400', NEAR, 90)), own, RULE)!.features).toEqual([]);
    });

    // The networks disagree on one bus's delay by up to half an hour; close by, the position decides.
    it('leaves out a vehicle of the same line close by whatever its delay', () => {
        const own = collection(bus('pid-1', '400', AT, 60));
        expect(withoutTwinVehicles(collection(bus('duk-1', '400', NEAR, 1800)), own, RULE)!.features).toEqual([]);
    });

    // Two buses of one line passing each other are two vehicles.
    it('keeps a vehicle of the same line close by heading the other way', () => {
        const own = collection(bus('pid-1', '400', AT, 60, 0));
        expect(withoutTwinVehicles(collection(bus('duk-1', '400', NEAR, 60, 180)), own, RULE)!.features.map(f => f.properties.gtfs_trip_id)).toEqual(['duk-1']);
    });

    // One network's position can lag the other's by a kilometre.
    it('leaves out a lagging vehicle of the same line whose delay and heading agree', () => {
        const own = collection(bus('pid-1', '400', AT, 60, 0));
        expect(withoutTwinVehicles(collection(bus('duk-1', '400', LAGGING, 120, 20)), own, RULE)!.features).toEqual([]);
    });

    it('keeps a vehicle of another line, far away, or further off with a different delay or heading', () => {
        const own = collection(bus('pid-1', '400', AT, 60, 0));
        const other = collection(bus('a', '415', NEAR), bus('b', '400', FAR), bus('c', '400', LAGGING, 600, 0), bus('d', '400', LAGGING, 60, 180), bus('e', '400', LAGGING, null));
        expect(withoutTwinVehicles(other, own, RULE)!.features.map(f => f.properties.gtfs_trip_id)).toEqual(['a', 'b', 'c', 'd', 'e']);
    });

    it('returns the other network\'s collection itself when it holds no twin', () => {
        const other = collection(bus('a', '415', NEAR));
        expect(withoutTwinVehicles(other, collection(bus('pid-1', '400', AT)), RULE)).toBe(other);
    });
});

describe('twinVehicleOf', () => {
    it('finds the other network\'s report of the same vehicle for its panel', () => {
        const others = collection(bus('far', '400', FAR), bus('duk-1', '400', NEAR, 90));
        const own = bus('pid-1', '400', AT).properties;
        expect(twinVehicleOf(own, AT, others, RULE)?.properties.gtfs_trip_id).toBe('duk-1');
    });

    it('finds none without a position or a vehicle of the same line nearby', () => {
        const others = collection(bus('duk-1', '415', NEAR));
        expect(twinVehicleOf(bus('pid-1', '400', AT).properties, AT, others, RULE)).toBeUndefined();
        expect(twinVehicleOf(bus('pid-1', '415', AT).properties, undefined, others, RULE)).toBeUndefined();
    });
});

describe('replacedTwinTripId', () => {
    const twin = { city: 'idzk', tripId: 'idzk-1', vehicleId: null };

    it('leaves the twin\'s vehicle out where the open trip is drawn', () => {
        expect(replacedTwinTripId({ geometry: { coordinates: AT } }, twin)).toBe('idzk-1');
        expect(replacedTwinTripId({ geometry: { coordinates: AT } }, null)).toBeUndefined();
    });

    // A board pairs trips by timetable, so the open one may have no vehicle while its twin's runs.
    it('keeps the twin\'s vehicle while the open trip has no position', () => {
        expect(replacedTwinTripId({ geometry: null }, twin)).toBeUndefined();
        expect(replacedTwinTripId(null, twin)).toBeUndefined();
    });
});
