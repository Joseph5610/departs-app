import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { LiveVehicleCollection, LiveVehicleProperties } from '../../../_core/types';
import type { TripDelays } from '../../../_core/gtfsRtDecode';
import { departureDelay, mapDepartures, type DepartureSource } from './departuresMapper';

const NOW = Date.UTC(2026, 11, 4, 11, 0);
const vehicle = (delay: number | null) => ({ gtfs_trip_id: 't1', vehicle_id: '97036', delay }) as LiveVehicleProperties;

describe('departureDelay', () => {
    const tripDelay = { delay: 120, stops: new Map([['P1', 300]]) };

    it('takes the TripUpdate delay at the platform first', () => {
        expect(departureDelay('P1', vehicle(60), tripDelay)).toBe(300);
    });

    it('takes the vehicle delay where the update lists no such stop', () => {
        expect(departureDelay('P2', vehicle(60), tripDelay)).toBe(60);
    });

    it('takes the trip delay for a trip whose vehicle is not live', () => {
        expect(departureDelay('P2', undefined, tripDelay)).toBe(120);
    });

    it('is null with no live source', () => {
        expect(departureDelay('P2', undefined, undefined)).toBeNull();
    });
});

describe('mapDepartures with TripUpdates', () => {
    beforeEach(() => vi.setSystemTime(NOW));
    afterEach(() => vi.useRealTimers());

    const deps: DepartureSource[] = [
        { stopId: 'S', platformStopId: 'P1', tuple: ['t1', 'r1', 'Zlín', NOW + 10 * 60_000, 0, 0] },
        { stopId: 'S', platformStopId: 'P1', tuple: ['t2', 'r1', 'Zlín', NOW + 5 * 60_000, 0, 0] },
    ];
    const routes = { r1: { name: '31', type: 'bus' } } as never;
    const noVehicles: LiveVehicleCollection = { type: 'FeatureCollection', features: [] };

    it('applies the platform delay and reorders by the live time', () => {
        const delays: TripDelays = new Map([['t2', { delay: 600, stops: new Map([['P1', 600]]) }]]);
        const out = mapDepartures(deps, routes, noVehicles, delays);
        expect(out.map(d => [d.tripId, d.delay])).toEqual([['t1', null], ['t2', 600]]);
    });

    it('marks canceled trips', () => {
        const delays: TripDelays = new Map([['t1', { delay: null, canceled: true }]]);
        expect(mapDepartures(deps, routes, noVehicles, delays).find(d => d.tripId === 't1')?.isCanceled).toBe(true);
    });
});
