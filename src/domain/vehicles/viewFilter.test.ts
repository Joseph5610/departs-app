import { describe, expect, it } from 'vitest';
import type { AppVehicleCollection } from '@shared/api';
import { vehicle } from '@/test/factories';
import { fleetRefreshMs, withPositions } from './viewFilter';

describe('withPositions', () => {
    // Golemio can send a vehicle whose position failed to parse; the map and animation can't place it.
    it('drops vehicles sent without a position', () => {
        const placed = vehicle('trip-1');
        const collection: AppVehicleCollection = { type: 'FeatureCollection', features: [placed, { ...vehicle('trip-2'), geometry: null }] };

        expect(withPositions(collection).features).toEqual([placed]);
    });

    it('drops vehicles at the feeds\' [0, 0] placeholder', () => {
        const placed = vehicle('trip-1');
        const origin = { ...vehicle('trip-2'), geometry: { type: 'Point' as const, coordinates: [0, 0] as [number, number] } };

        expect(withPositions({ type: 'FeatureCollection', features: [placed, origin] }).features).toEqual([placed]);
    });

    it('returns the same collection when every vehicle is placed', () => {
        const collection: AppVehicleCollection = { type: 'FeatureCollection', features: [vehicle('trip-1')] };

        expect(withPositions(collection)).toBe(collection);
    });
});

describe('fleetRefreshMs', () => {
    const VIEW = '50,14,50.2,14.5';
    const fleet = (...coordinates: [number, number][]) => ({ type: 'FeatureCollection' as const, features: coordinates.map((at, i) => vehicle(`trip-${i}`, {}, at)) });
    const input = { fleet: fleet([16.6, 49.2]), isShown: false, view: VIEW, refreshMs: 10_000 };

    it('polls a neighbour with no vehicle near the view less often', () => {
        expect(fleetRefreshMs(input)).toBe(30_000);
        expect(fleetRefreshMs({ ...input, fleet: fleet() })).toBe(30_000);
    });

    it('polls a neighbour at the full rate with one vehicle in the view or about to enter it', () => {
        expect(fleetRefreshMs({ ...input, fleet: fleet([16.6, 49.2], [14.2, 50.1]) })).toBe(10_000);
        expect(fleetRefreshMs({ ...input, fleet: fleet([14.53, 50.1]) })).toBe(10_000);
    });

    // The panel and the statistics read these wherever the map is.
    it('never slows the selected region or the opened network', () => {
        expect(fleetRefreshMs({ ...input, isShown: true })).toBe(10_000);
    });

    it('keeps the full rate until the first answer and the first view', () => {
        expect(fleetRefreshMs({ ...input, fleet: undefined })).toBe(10_000);
        expect(fleetRefreshMs({ ...input, view: null })).toBe(10_000);
    });

    it('never polls more often than the user chose', () => {
        expect(fleetRefreshMs({ ...input, refreshMs: 60_000 })).toBe(60_000);
    });
});
