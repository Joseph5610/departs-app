import { describe, expect, it } from 'vitest';
import type { StopTimeFeature, VehicleDetail } from '@/types';
import { stopTime, vehicleDetail } from '@/test/factories';
import { canTellApart, joinTrips, replacedTwinTripId } from './joinTrips';
import { delaySourceOf } from './status';

/** The place `n` along the line, about 7 km from the next one; `offset` puts a network's own point some 70 m aside. */
const place = (n: number, offset = 0): [number, number] => [14.3 + n * 0.1, 50.4 + offset];
const call = (sequence: number, n: number, time: string, overrides: Partial<StopTimeFeature['properties']> = {}, offset = 0): StopTimeFeature => ({
    ...stopTime(sequence, time, overrides), geometry: { type: 'Point', coordinates: place(n, offset) },
});
const trip = (id: string, stops: StopTimeFeature[], overrides: Partial<VehicleDetail> = {}): VehicleDetail =>
    vehicleDetail({ gtfs_trip_id: id, vehicle_id: null, is_static_fallback: true, stop_times: { features: stops }, ...overrides });
const twinCalls = (overrides: Partial<StopTimeFeature['properties']> = {}) =>
    [call(1, 1, '14:00:00', overrides, 0.0006), call(2, 2, '14:10:00', overrides, 0.0006), call(3, 3, '14:20:00', overrides, 0.0006)];
const ownCalls = (overrides: Partial<StopTimeFeature['properties']> = {}) =>
    [call(5, 1, '14:00:00', overrides), call(6, 2, '14:10:00', overrides), call(7, 3, '14:20:00', overrides)];

const join = (own: VehicleDetail, twin: VehicleDetail) => joinTrips(own, 'duk', twin)!;
const sequences = (v: VehicleDetail) => v.joined?.stops.map(s => s.properties.stop_sequence);

describe('joinTrips: whether two networks list one trip', () => {
    it('joins trips calling at the same places at the same times', () => {
        expect(join(trip('own', ownCalls()), trip('twin', twinCalls())).joined).toMatchObject({ city: 'duk', tripId: 'twin' });
    });

    // One network writes a stop's arrival where the other has its departure.
    it('takes times a minute apart as the same call', () => {
        const twin = trip('twin', twinCalls().map(s => ({ ...s, properties: { ...s.properties, arrival_time: s.properties.arrival_time.replace(':00', ':01').replace(/:\d\d$/, ':00') } })));
        expect(join(trip('own', ownCalls()), twin).joined).toBeDefined();
    });

    // Line 400's two vehicles stood at one terminus, their trips an hour apart.
    it('leaves a trip of the same line an hour later alone', () => {
        const own = trip('own', ownCalls());
        const later = trip('twin', [call(1, 1, '15:00:00'), call(2, 2, '15:10:00'), call(3, 3, '15:20:00')]);
        expect(join(own, later)).toBe(own);
    });

    // DÚK places only a few of line 400's stops beyond its region.
    it('joins a trip whose other stops have no position, pairing those by the same minute', () => {
        const twin = trip('twin', twinCalls({ zone_id: '990' }).map((s, i) => (i === 1 ? { ...s, geometry: undefined } : s)));
        expect(join(trip('own', ownCalls()), twin).joined!.stops.map(s => s.properties.twin_zone_id)).toEqual(['990', '990', '990']);
    });

    it('leaves a trip matching only by time alone', () => {
        const own = trip('own', ownCalls());
        expect(join(own, trip('twin', twinCalls().map(s => ({ ...s, geometry: undefined }))))).toBe(own);
    });

    it('leaves a trip meeting it at a single stop alone', () => {
        const own = trip('own', ownCalls());
        expect(join(own, trip('twin', [call(1, 3, '14:20:00'), call(2, 4, '14:30:00'), call(3, 5, '14:40:00')]))).toBe(own);
    });

    it('leaves the return trip through the same stops alone', () => {
        const own = trip('own', ownCalls());
        expect(join(own, trip('twin', [call(1, 3, '14:00:00'), call(2, 2, '14:10:00'), call(3, 1, '14:20:00')]))).toBe(own);
    });

    it('pairs calls on the two sides of midnight', () => {
        const own = trip('own', [call(1, 1, '23:50:00'), call(2, 2, '24:05:00')]);
        expect(join(own, trip('twin', [call(1, 1, '23:50:00'), call(2, 2, '00:05:00')])).joined).toBeDefined();
    });

    // Town stops 300 m and a minute apart all pass for one place at one time.
    it('pairs each of several stops close together with its own', () => {
        const town = (sequence: number, metres: number, time: string, zone_id?: string): StopTimeFeature => ({
            ...stopTime(sequence, time, { zone_id }), geometry: { type: 'Point', coordinates: [14.3, 50.4 + metres / 111_200] },
        });
        const twin = trip('twin', [town(1, 0, '14:00:00', 'A'), town(2, 300, '14:01:00', 'B'), town(3, 600, '14:02:00', 'C')]);
        const joined = join(trip('own', [town(1, 300, '14:01:00'), town(2, 600, '14:02:00')]), twin).joined!;
        expect(joined.stops.map(s => s.properties.twin_zone_id)).toEqual(['A', 'B', 'C']);
    });

    it('shows the open trip as it is until the other network answers', () => {
        const own = trip('own', ownCalls());
        expect(joinTrips(own, 'duk', null)).toBe(own);
        expect(joinTrips(null, 'duk', trip('twin', twinCalls()))).toBeNull();
    });
});

describe('joinTrips: what the other network adds', () => {
    // PID lists S32 only from its own border on.
    it('adds the stops before and after, leaving the open trip\'s sequences as they were', () => {
        const twin = trip('twin', [call(1, 0, '13:50:00', { stop_id: 'before' }), ...[1, 2, 3].map(n => call(n + 1, n, `14:${n - 1}0:00`)), call(5, 4, '14:30:00', { stop_id: 'after' })], { trip_headsign: 'Děčín' });
        const joined = join(trip('own', ownCalls()), twin);
        expect(sequences(joined)).toEqual([4, 5, 6, 7, 8]);
        expect(joined.joined!.stops[0].properties).toMatchObject({ stop_id: 'before', city: 'duk' });
        expect(joined.joined!.stops[1].properties.city).toBeUndefined();
        expect(joined.stop_times!.features.map(s => s.properties.stop_sequence)).toEqual([5, 6, 7]);
        expect(joined.trip_headsign).toBe('Děčín');
    });

    it('shows two zone columns only where both networks have zones', () => {
        const both = join(trip('own', ownCalls({ zone_id: '4' })), trip('twin', twinCalls({ zone_id: '990' })));
        expect(both.joined!.hasBothZones).toBe(true);
        expect(both.joined!.stops[0].properties).toMatchObject({ zone_id: '4', twin_zone_id: '990' });

        const outside = join(trip('own', ownCalls({ zone_id: '-' })), trip('twin', twinCalls({ zone_id: '990' })));
        expect(outside.joined!.hasBothZones).toBe(false);
        expect(outside.joined!.stops[0].properties).toMatchObject({ zone_id: undefined, twin_zone_id: '990' });
    });

    it('shows no zone at a stop outside the zones that only the open network lists', () => {
        const own = trip('own', [...ownCalls({ zone_id: '4' }), call(8, 4, '14:30:00', { zone_id: '-' })]);
        expect(join(own, trip('twin', twinCalls({ zone_id: '990' }))).joined!.stops[3].properties.zone_id).toBeUndefined();
    });

    it('takes transfers the open network does not list, naming the network they open in', () => {
        const connection = { trip_id: 'c', line: '620', headsign: 'Slavkov', departure_time: '14:15:00', delay: null, max_wait_s: 600, min_transfer_s: 60 };
        const joined = join(trip('own', ownCalls()), trip('twin', twinCalls({ connections: [connection], is_request_stop: true })));
        expect(joined.joined!.stops[1].properties).toMatchObject({ is_request_stop: true, connections: [{ trip_id: 'c', city: 'duk' }] });
    });

    it('keeps the known delay where the network reporting the position knows none', () => {
        const twin = trip('twin', twinCalls(), { is_static_fallback: false, delay: null, geometry: { type: 'Point', coordinates: place(2) } });
        expect(join(trip('own', ownCalls(), { delay: 90 }), twin)).toMatchObject({ delay: 90, geometry: { coordinates: place(2) } });
    });

    // IDS JMK lists S6 by timetable only while IDZK reports its delay.
    it('takes the delay and progress of the network that reports the vehicle', () => {
        const twin = trip('twin', twinCalls(), { is_static_fallback: false, delay: 120, last_stop_sequence: 2, state_position: 'on_track', geometry: { type: 'Point', coordinates: place(2) } });
        const joined = join(trip('own', ownCalls()), twin);
        expect(joined).toMatchObject({ delay: 120, last_stop_sequence: 6, is_static_fallback: false, geometry: { coordinates: place(2) } });
        // Brno's push channel says nothing about a delay IDZK reports.
        expect(delaySourceOf(joined, true)).toBe('standard');
    });

    it('keeps the open network\'s live data where it reports the vehicle too', () => {
        const live = { is_static_fallback: false, state_position: 'on_track' as const, geometry: { type: 'Point' as const, coordinates: place(1) } };
        const joined = join(trip('own', ownCalls(), { ...live, delay: 60, last_stop_sequence: 5 }), trip('twin', twinCalls(), { ...live, delay: 300, last_stop_sequence: 2 }));
        expect(joined).toMatchObject({ delay: 60, last_stop_sequence: 5 });
    });

    it('keeps the vehicle at the last common stop while it passes one only the other network lists', () => {
        const twin = trip('twin', [call(1, 1, '14:00:00'), call(2, 1.5, '14:05:00'), call(3, 2, '14:10:00'), call(4, 3, '14:20:00')], { is_static_fallback: false, last_stop_sequence: 2 });
        expect(join(trip('own', ownCalls()), twin).last_stop_sequence).toBe(5);
    });

    it('draws a vehicle standing at a stop only the other network lists as past the common one, not at it', () => {
        const calls = [call(1, 1, '14:00:00'), call(2, 1.5, '14:05:00'), call(3, 2, '14:10:00'), call(4, 3, '14:20:00')];
        const standingAt = (last_stop_sequence: number) => join(trip('own', ownCalls()), trip('twin', calls, { is_static_fallback: false, state_position: 'at_stop', last_stop_sequence }));
        expect(standingAt(2)).toMatchObject({ last_stop_sequence: 5, state_position: 'on_track' });
        expect(standingAt(3)).toMatchObject({ last_stop_sequence: 6, state_position: 'at_stop' });
    });

    it('keeps a cancellation either network reports while no vehicle of the open one runs', () => {
        const live = { is_static_fallback: false, state_position: 'on_track' as const, geometry: { type: 'Point' as const, coordinates: place(2) } };
        const canceled = { state_position: 'canceled' as const };
        expect(join(trip('own', ownCalls(), canceled), trip('twin', twinCalls(), live))).toMatchObject({ state_position: 'canceled', is_static_fallback: true, joined: { carriesLive: false } });
        expect(join(trip('own', ownCalls()), trip('twin', twinCalls(), canceled)).state_position).toBe('canceled');
        expect(join(trip('own', ownCalls(), live), trip('twin', twinCalls(), canceled)).state_position).toBe('on_track');
    });

    it('goes on in a zone over a stop its network does not list, but not past the last it does', () => {
        const own = trip('own', [1, 2, 3, 4].map(n => call(n, n, `14:${n}0:00`, { zone_id: '5' })));
        const twin = trip('twin', [1, 3].map(n => call(n, n, `14:${n}0:00`, { zone_id: '659' })));
        expect(join(own, twin).joined!.stops.map(s => s.properties.twin_zone_id)).toEqual(['659', '659', '659', undefined]);
    });
});

describe('canTellApart', () => {
    // A live-only detail names a few stops until its trip is matched to the timetable.
    it('waits for the whole timetable of both', () => {
        const liveOnly = trip('twin', [call(1, 1, '14:00:00'), call(2, 2, '', { stop_id: 'incomplete-gap' }), call(3, 3, '14:20:00')]);
        expect(canTellApart(trip('own', ownCalls()), trip('twin', twinCalls()))).toBe(true);
        expect(canTellApart(trip('own', ownCalls()), liveOnly)).toBe(false);
        expect(canTellApart(trip('own', ownCalls()), null)).toBe(false);
    });
});

describe('joinTrips: the vehicle\'s description', () => {
    const pid = { operator: 'ČSAD SLANÝ', vehicle_type: 'Setra S 418 LE business', is_wheelchair_accessible: true, is_air_conditioned: true, vehicle_registration_number: '7764' };
    const duk = { operator: 'Doprava Ústeckého kraje', vehicle_registration_number: '9021', is_wheelchair_accessible: false, is_air_conditioned: null };

    // DÚK names no model and numbers the vehicle its own way.
    it('comes with its number from the network that knows the model, whichever is open', () => {
        const pidTrip = trip('pid', ownCalls(), { vehicle_id: 'service-3-7764', vehicle_descriptor: pid, run_number: 1 });
        const dukTrip = trip('duk', twinCalls(), { vehicle_id: '9021', vehicle_descriptor: duk });
        const fromDuk = joinTrips(dukTrip, 'prague', pidTrip)!;
        expect(fromDuk).toMatchObject({ vehicle_id: '9021', run_number: 1, vehicle_descriptor: pid, joined: { describesVehicle: true } });
        const fromPid = join(pidTrip, dukTrip);
        expect(fromPid).toMatchObject({ vehicle_descriptor: pid, joined: { describesVehicle: false } });
    });

    it('takes the operator the other network knows, keeping its own number', () => {
        const own = trip('duk', ownCalls(), { vehicle_id: '20530', vehicle_descriptor: { ...duk, vehicle_registration_number: '20530' } });
        const twin = trip('pid', twinCalls(), { vehicle_id: 'train-16716', vehicle_descriptor: { operator: 'ČESKÉ DRÁHY' } });
        expect(join(own, twin).vehicle_descriptor).toMatchObject({ operator: 'ČESKÉ DRÁHY', vehicle_registration_number: '20530' });
    });

    it('keeps the network\'s name where neither knows the operator', () => {
        const own = trip('duk', ownCalls(), { vehicle_id: '9021', vehicle_descriptor: duk });
        expect(join(own, trip('pid', twinCalls())).vehicle_descriptor?.operator).toBe('Doprava Ústeckého kraje');
    });
});

describe('replacedTwinTripId', () => {
    const joined = { city: 'idzk', tripId: 'idzk-1', vehicleId: null };
    const onMap = { city: 'idzk', tripId: 'idzk-2', vehicleId: null };
    const geometry = { type: 'Point' as const, coordinates: place(1) };

    it('leaves the twin\'s vehicle out where the open trip is drawn', () => {
        expect(replacedTwinTripId({ geometry, joined }, onMap)).toBe('idzk-1');
        expect(replacedTwinTripId({ geometry }, null)).toBeUndefined();
    });

    it('leaves out the vehicle the map takes for the same until the trips are joined', () => {
        expect(replacedTwinTripId({ geometry }, onMap)).toBe('idzk-2');
    });

    it('keeps the twin\'s vehicle while the open trip has no position', () => {
        expect(replacedTwinTripId({ joined }, onMap)).toBeUndefined();
        expect(replacedTwinTripId(null, onMap)).toBeUndefined();
    });
});
