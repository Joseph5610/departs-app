import { describe, expect, it } from 'vitest';
import type { AppVehicleCollection } from '@shared/api';
import type { VehicleCollection } from '@/types';
import { NOW, at, vehicle } from '@/test/factories';
import { fleetPollPath, isFleetDown, readNetworkFleets, recutPath, withRecutFleets } from './networkFleets';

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

describe('isFleetDown', () => {
    it('counts the selected network down when it could not be read and nothing was kept', () => {
        const read = readNetworkFleets({ networks: { idzk: fleet('ok', 0, ['z1']) }, failed: ['brno'] }, undefined, NOW, MAX_KEPT_MS);
        expect(isFleetDown(read, 'brno')).toBe(true);
        expect(isFleetDown(read, 'idzk')).toBe(false);
    });

    it('counts a network whose positions are held as down', () => {
        const read = readNetworkFleets({ networks: {}, failed: ['brno'] }, { brno: fleet('ok', -60_000, ['b-old']) }, NOW, MAX_KEPT_MS);
        expect(isFleetDown(read, 'brno')).toBe(true);
    });
});

describe('fleetPollPath', () => {
    it('reads the selected network alone whole, without the view', () => {
        expect(fleetPollPath(['brno'], 'brno', '49,16,50,17')).toBe('/vehicles?regions=brno');
    });

    it('cuts the others to the view while the selected network stays whole', () => {
        expect(fleetPollPath(['brno', 'idzk'], 'brno', '49,16,50,17')).toBe('/vehicles?regions=brno,idzk&whole=brno&bounds=49,16,50,17');
    });

    it('reads every network whole without a view', () => {
        expect(fleetPollPath(['brno', 'idzk'], 'brno', null)).toBe('/vehicles?regions=brno,idzk');
    });
});

describe('recutPath', () => {
    it('asks only for the other networks, cut to the view', () => {
        expect(recutPath(['duk', 'idzk', 'prague'], 'prague', '49,14,51,15')).toBe('/vehicles?regions=duk,idzk&bounds=49,14,51,15');
    });

    it('asks nothing with no other network or no view', () => {
        expect(recutPath(['brno'], 'brno', '49,16,50,17')).toBeNull();
        expect(recutPath(['brno', 'idzk'], 'brno', null)).toBeNull();
    });
});

describe('withRecutFleets', () => {
    it('replaces the other networks and keeps the selected fleet itself', () => {
        const current = { brno: fleet('ok', 0, ['b1']), idzk: fleet('ok', 0, ['z-west']) };
        const recut = { idzk: fleet('ok', 0, ['z-east']), brno: fleet('ok', 0, ['b-other']) };
        const next = withRecutFleets(current, recut, 'brno');
        expect(next.brno).toBe(current.brno);
        expect(next.idzk).toBe(recut.idzk);
    });

    it('adds a network come into view and drops one gone from it', () => {
        const current = { brno: fleet('ok', 0, ['b1']), idzk: fleet('ok', 0, ['z1']) };
        const next = withRecutFleets(current, { jihlava: fleet('ok', 0, ['j1']) }, 'brno');
        expect(Object.keys(next).sort()).toEqual(['brno', 'jihlava']);
    });
});
