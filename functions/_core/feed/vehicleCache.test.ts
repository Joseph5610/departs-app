import { describe, expect, it } from 'vitest';
import type { AppVehicleCollection, AppVehicleProperties } from '../types';
import { CachedFleet } from './vehicleCache';

const LISTED: AppVehicleProperties = {
    vehicle_id: '811', gtfs_trip_id: 'trip-1', route_id: 'route-1', route_short_name: '491', route_type: 'bus', bearing: 106, delay: 60,
    state_position: 'on_track', origin_timestamp: '2026-12-19T11:59:50.000Z', last_stop_id: 'U1Z1',
};
const DETAIL_ONLY: Partial<AppVehicleProperties> = {
    trip_headsign: 'Ústí nad Labem', last_stop_sequence: 4, run_number: 7, vehicle_descriptor: { operator: 'Doprava Ústeckého kraje' },
};
const stored = (properties: AppVehicleProperties): AppVehicleCollection => ({
    type: 'FeatureCollection', features: [{ type: 'Feature', geometry: { type: 'Point', coordinates: [16.61241912841797, 49.19124221801758] }, properties }],
});
const fleetOf = (properties: AppVehicleProperties, lastUpdated?: string) => new CachedFleet(1, JSON.stringify(stored(properties)), lastUpdated, undefined);
const answer = (fleet: CachedFleet, status = 'ok') => JSON.parse(new TextDecoder().decode(fleet.answerBytes(status)));

describe('CachedFleet answer', () => {
    it('sends only the listed fields, positions to six decimals, with last_updated and status', () => {
        expect(answer(fleetOf({ ...LISTED, ...DETAIL_ONLY }, '2026-12-19T12:00:00.000Z'))).toEqual({
            type: 'FeatureCollection',
            features: [{ type: 'Feature', geometry: { type: 'Point', coordinates: [16.612419, 49.191242] }, properties: LISTED }],
            last_updated: '2026-12-19T12:00:00.000Z',
            status: 'ok',
        });
    });

    it('leaves the stored vehicles whole for details and boards', () => {
        const fleet = fleetOf({ ...LISTED, ...DETAIL_ONLY });
        fleet.answerBytes('ok');
        expect(fleet.collection.features).toEqual(stored({ ...LISTED, ...DETAIL_ONLY }).features);
    });

    it('reads the same from bytes as from text', () => {
        const fleet = fleetOf({ ...LISTED, ...DETAIL_ONLY });
        expect(answer(new CachedFleet(1, fleet.bytes, undefined, undefined))).toEqual(answer(fleet));
    });

    it('builds a new answer when the status changes', () => {
        const fleet = fleetOf(LISTED);
        const ok = fleet.answerBytes('ok');
        expect(fleet.answerBytes('ok')).toBe(ok);
        expect(answer(fleet, 'stale').status).toBe('stale');
    });
});
