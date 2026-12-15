import { describe, expect, it } from 'vitest';
import type { AppVehicleCollection } from '@shared/api';
import type { VehicleCollection } from '@/types';
import { NOW, at, vehicle } from '@/test/factories';
import { readNetworkFleets } from './networkFleets';

const MAX_KEPT_MS = 5 * 60_000;
const fleet = (status: AppVehicleCollection['status'], updatedOffsetMs: number, tripIds: string[]): VehicleCollection =>
    ({ type: 'FeatureCollection', status, last_updated: at(updatedOffsetMs), features: tripIds.map(id => vehicle(id)) });

describe('readNetworkFleets', () => {
    it('takes each live network as answered', () => {
        const { fleets, held } = readNetworkFleets({ networks: { brno: fleet('ok', 0, ['b1']), idzk: fleet('ok', 0, ['z1']) } }, undefined, NOW, MAX_KEPT_MS);
        expect(Object.keys(fleets)).toEqual(['brno', 'idzk']);
        expect(fleets.idzk.features.map(f => f.properties.gtfs_trip_id)).toEqual(['z1']);
        expect(held).toEqual([]);
    });

    it('keeps an offline network\'s recent positions without holding back the others', () => {
        const previous = { idzk: fleet('ok', -60_000, ['z-old']) };
        const { fleets, held } = readNetworkFleets({ networks: { brno: fleet('ok', 0, ['b1']), idzk: fleet('upstream_offline', -60_000, []) } }, previous, NOW, MAX_KEPT_MS);
        expect(fleets.idzk).toBe(previous.idzk);
        expect(fleets.brno.features.map(f => f.properties.gtfs_trip_id)).toEqual(['b1']);
        expect(held).toEqual(['idzk']);
    });

    it('keeps the recent positions of a network that could not be read', () => {
        const previous = { idzk: fleet('ok', -60_000, ['z-old']) };
        const { fleets, held } = readNetworkFleets({ networks: {}, failed: ['idzk'] }, previous, NOW, MAX_KEPT_MS);
        expect(fleets.idzk).toBe(previous.idzk);
        expect(held).toEqual(['idzk']);
    });

    it('shows the outage once the kept positions are too old', () => {
        const previous = { idzk: fleet('ok', -MAX_KEPT_MS - 1, ['z-old']) };
        const { fleets, held } = readNetworkFleets({ networks: { idzk: fleet('upstream_offline', 0, []) } }, previous, NOW, MAX_KEPT_MS);
        expect(fleets.idzk.status).toBe('upstream_offline');
        expect(held).toEqual([]);
    });
});
