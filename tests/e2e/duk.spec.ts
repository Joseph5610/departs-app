import { test, expect } from '../fixtures/test';
import { CITY_FACTS } from '../../shared/cities';
import { FRONTEND_CITIES_CONFIG } from '../../src/config/cities';
import { liveBody } from '../fixtures/liveApi';

/** Ústí n.L., Divadlo and its platform 1. Fixed ids: CI must not fetch data.departs.app itself, where Bot Fight Mode challenges runner IPs. */
const STATION_ID = '1734';
const PLATFORM_ID = '1734-1';
const PLATFORM_CODE = '1';

test.describe('Ústecký kraj (DÚK) Backend API tests', () => {
    test.skip(!FRONTEND_CITIES_CONFIG['duk'], 'DÚK support is currently disabled in config');

    test('should be listed as a Czech city without an alerts source', () => {
        const city = CITY_FACTS.duk;
        expect(city.country).toBe('CZ');
        expect(city.hasAlerts).toBeFalsy();
    });

    test('should return departures for a station and only that platform for a platform', async ({ request }) => {
        // At once: with the feeds hanging, one after the other would outlast the test.
        const [stationRes, platformRes] = await Promise.all([STATION_ID, PLATFORM_ID].map(id => request.get(`/api/duk/departures?stopId=${id}`)));
        const station = await liveBody<{ departures: unknown[] }>(stationRes);
        if (station) expect(Array.isArray(station.departures)).toBe(true);

        const platform = await liveBody<{ departures: Array<{ platform?: string; stopId: string }> }>(platformRes);
        for (const dep of platform?.departures ?? []) {
            expect(dep.stopId).toBe(PLATFORM_ID);
            if (dep.platform) expect(dep.platform).toBe(PLATFORM_CODE);
        }
    });

    test('should return a vehicle collection', async ({ request }) => {
        const data = await liveBody<{ type: string; features: unknown[] }>(await request.get('/api/duk/vehicles'));
        if (!data) return;
        expect(data.type).toBe('FeatureCollection');
        expect(Array.isArray(data.features)).toBe(true);
        // The collection may legitimately be empty overnight.
    });

    test('should return an empty alerts payload', async ({ request }) => {
        const res = await request.get('/api/duk/alerts');
        expect(res.ok()).toBeTruthy();
        expect((await res.json()).alerts).toEqual([]);
    });
});
