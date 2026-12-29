import { describe, expect, it } from 'vitest';
import type { CityUseCases } from '../../_domain/useCases';
import type { LiveVehicleCollection, LiveVehicleFeature } from '../../_core/types';
import type { McpContext } from '../types';
import { handleGetRealtimeVehicles } from './getRealtimeVehicles';

const ctx = { env: {}, waitUntil: () => undefined } as unknown as McpContext;
const vehicle = (vehicle_id: string, route_short_name: string) => ({
    type: 'Feature',
    geometry: { type: 'Point', coordinates: [14.4, 50.1] },
    properties: { vehicle_id, gtfs_trip_id: `t-${vehicle_id}`, route_short_name, route_type: 'tram', delay: 60 },
}) as unknown as LiveVehicleFeature;
const fleet: LiveVehicleCollection = { type: 'FeatureCollection', features: [vehicle('1', 'X9'), vehicle('2', '22'), vehicle('3', 'x9')] };
const city = { vehicles: { getVehicles: () => Promise.resolve(fleet) } } as unknown as CityUseCases;
const ids = (result: unknown) => (result as { vehicles: { vehicle_id: string }[] }).vehicles.map(v => v.vehicle_id);

describe('handleGetRealtimeVehicles', () => {
    it('keeps only the asked line, whatever its case', async () => {
        expect(ids(await handleGetRealtimeVehicles({ line: ' x9 ' }, ctx, city, 'prague'))).toEqual(['1', '3']);
    });

    it('lists the whole fleet without a line', async () => {
        expect(ids(await handleGetRealtimeVehicles({}, ctx, city, 'prague'))).toEqual(['1', '2', '3']);
    });
});
