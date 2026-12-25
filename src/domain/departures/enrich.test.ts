import { describe, expect, it } from 'vitest';
import type { Departure, RouteInfo, VehicleFeature } from '@/types';
import { routeJoinKey } from '@/domain/routes/routeType';
import { MIN, NOW, at, departure, feeder, indexBy, patch, vehicle } from '@/test/factories';
import { enrichLiveDepartures } from './enrich';
import type { PatchIndex } from '@/domain/realtime/patches';

interface Inputs {
    vehicles?: VehicleFeature[];
    byTripId?: PatchIndex;
    byVehicleId?: PatchIndex;
    routes?: RouteInfo[];
    byId?: Map<string, RouteInfo>;
}

const enrich = (departures: Departure[], { vehicles = [], byTripId = new Map(), byVehicleId = new Map(), routes = [], byId = new Map() }: Inputs = {}) =>
    enrichLiveDepartures(
        departures,
        indexBy(vehicles, (v) => v.properties.gtfs_trip_id),
        byTripId,
        byVehicleId,
        new Map(routes.map((r) => [routeJoinKey(r.type, r.name), r])),
        byId,
        NOW,
    );

// The live pipeline every fetched departure goes through before the board shows it.
describe('enrichLiveDepartures', () => {
    // IDZK: Kroměříž and Vsetín both run a bus `4`; the departure's route id tells whose colour it wears.
    it('colours a departure by its route id over its line name', () => {
        const kromeriz: RouteInfo = { name: '4', type: 'bus', route_color: '#E95000' };
        const vsetin: RouteInfo = { name: '4', type: 'bus', route_color: '#57B32B' };
        const [result] = enrich([departure({ line: '4', type: 'bus', route_id: 'mhd_kromeriz_775004' })], {
            routes: [vsetin],
            byId: new Map([['mhd_kromeriz_775004', kromeriz], ['mhd_vsetin_945604', vsetin]]),
        });

        expect(result?.route_color).toBe('#E95000');
    });

    // DÚK: the board's U57 is the timetable's S57; its L2 to Česká Lípa runs on as the timetable's L4.
    it('keeps the board\'s line and adds the timetable\'s name, colouring by the board\'s where the network has it', () => {
        const [s57, l2, l4]: RouteInfo[] = [{ name: 'S57', type: 'train', route_color: '#111111' }, { name: 'L2', type: 'train', route_color: '#222222' }, { name: 'L4', type: 'train', route_color: '#444444' }];
        const board = [departure({ line: 'U57', type: 'train', route_id: 's57' }), departure({ line: 'L2', type: 'train', route_id: 'l4' })];
        const result = enrich(board, { routes: [s57, l2, l4], byId: new Map([['s57', s57], ['l2', l2], ['l4', l4]]) });

        expect(result.map(d => [d.line, d.timetableLine, d.route_color])).toEqual([['U57', 'S57', '#111111'], ['L2', 'L4', '#222222']]);
    });

    it('colours a trip the departure waits for by its route id too', () => {
        const kromeriz: RouteInfo = { name: '4', type: 'bus', route_color: '#E95000' };
        const vsetin: RouteInfo = { name: '4', type: 'bus', route_color: '#57B32B' };
        const [result] = enrich([departure({ connections: [feeder({ line: '4', type: 'bus', route_id: 'mhd_kromeriz_775004' })] })], {
            routes: [vsetin],
            byId: new Map([['mhd_kromeriz_775004', kromeriz]]),
        });

        expect(result?.connections?.[0]?.route_color).toBe('#E95000');
    });

    it('applies a fresh push delay and moves the countdown timestamp with it', () => {
        const [result] = enrich([departure()], { byTripId: new Map([['trip-1', patch({ tripId: 'trip-1', delay: 120 })]]) });

        expect(result).toMatchObject({ delay: 120, timestamp: at(7 * MIN), is_enriched: true });
    });

    // The push stream's own delay change must reach the board, where fetches never saw a delay.
    it('carries a pushed delay change newer than the fetched one onto the departure', () => {
        const pushed = patch({ tripId: 'trip-1', delay: 120, delayDelta: 60, delayChangedAt: NOW });
        const [result] = enrich([departure({ delay: null, lastDelayUpdate: NOW - MIN })], { byTripId: new Map([['trip-1', pushed]]) });

        expect(result).toMatchObject({ delay: 120, delayDelta: 60, lastDelayUpdate: NOW });
    });

    it('leaves out a pushed delay change older than its visible time', () => {
        const pushed = patch({ tripId: 'trip-1', delay: 120, delayDelta: 60, delayChangedAt: NOW - MIN });
        const [result] = enrich([departure({ delay: null })], { byTripId: new Map([['trip-1', pushed]]) });

        expect(result.delayDelta).toBeUndefined();
    });

    it('keeps the fetched delay change when it is newer than the pushed one', () => {
        const pushed = patch({ tripId: 'trip-1', delay: 120, delayDelta: 60, delayChangedAt: NOW - 1000 });
        const [result] = enrich([departure({ delayDelta: -30, lastDelayUpdate: NOW })], { byTripId: new Map([['trip-1', pushed]]) });

        expect(result).toMatchObject({ delayDelta: -30, lastDelayUpdate: NOW });
    });

    it('ignores a push patch older than the silence TTL', () => {
        const stale = patch({ tripId: 'trip-1', delay: 120, receivedAt: NOW - 5 * MIN });
        const [result] = enrich([departure()], { byTripId: new Map([['trip-1', stale]]) });

        expect(result.delay).toBe(0);
        expect(result.timestamp).toBe(at(5 * MIN));
    });

    // The departures API often lacks the vehicle id; the live stream supplies it, which unlocks vehicle-keyed patches.
    it('takes the vehicle from the live stream and matches its vehicle patch', () => {
        const [result] = enrich([departure()], {
            vehicles: [vehicle('trip-1')],
            byVehicleId: new Map([['veh-trip-1', patch({ vehicleId: 'veh-trip-1', delay: 60 })]]),
        });

        expect(result.vehicleId).toBe('veh-trip-1');
        expect(result.delay).toBe(60);
    });

    it('drops a departure past the grace period unless its delay keeps it ahead', () => {
        const gone = departure({ tripId: 'gone', scheduled: at(-3 * MIN), timestamp: at(-3 * MIN) });
        const late = departure({ tripId: 'late', scheduled: at(-3 * MIN), timestamp: at(-3 * MIN) });
        const result = enrich([gone, late], { byTripId: new Map([['late', patch({ tripId: 'late', delay: 240 })]]) });

        expect(result.map((d) => d.tripId)).toEqual(['late']);
    });

    // hold = on-time hold + feeder's live delay, floored at 0; past max_wait the departure won't wait.
    it('computes each feeder hold from its live delay and flags one that will miss', () => {
        const [result] = enrich(
            [departure({ connections: [feeder({ trip_id: 'on-time' }), feeder({ trip_id: 'late' }), feeder({ trip_id: 'early' }), feeder({ trip_id: 'not-running' })] })],
            { vehicles: [vehicle('on-time', { delay: 0 }), vehicle('late', { delay: 300 }), vehicle('early', { delay: -120 })] },
        );

        expect(result.connections?.map(({ trip_id, hold_s, will_miss }) => ({ trip_id, hold_s, will_miss }))).toEqual([
            { trip_id: 'on-time', hold_s: 60, will_miss: false },
            { trip_id: 'late', hold_s: 360, will_miss: true },
            { trip_id: 'early', hold_s: 0, will_miss: false },
            { trip_id: 'not-running', hold_s: null, will_miss: false },
        ]);
    });

    // DÚK reuses line numbers across modes, so the routes join is keyed on type + name.
    it('brands a line by mode, so a reused line number keeps its own colour', () => {
        const result = enrich(
            [departure({ tripId: 'bus', line: '70', type: 'bus' }), departure({ tripId: 'trolley', line: '70', type: 'trolleybus' })],
            { routes: [{ name: '70', type: 'bus', route_color: '007DA8' }, { name: '70', type: 'trolleybus', route_color: '80166F' }] },
        );

        expect(result.map((d) => d.route_color)).toEqual(['007DA8', '80166F']);
    });
});
