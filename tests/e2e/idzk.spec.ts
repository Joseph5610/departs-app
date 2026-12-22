import { test, expect } from '../fixtures/test';
import { CITY_FACTS } from '../../shared/cities';
import { FRONTEND_CITIES_CONFIG } from '../../src/config/cities';
import { liveBody } from '../fixtures/liveApi';

/** Zlín, aut.nádr. A fixed id: CI must not fetch data.departs.app itself, where Bot Fight Mode challenges runner IPs. */
const STATION_ID = 'ST41994';

test.describe('Zlínský kraj (IDZK) Backend API tests', () => {
    test.skip(!FRONTEND_CITIES_CONFIG['idzk'], 'IDZK support is currently disabled in config');

    test('should be listed as a Czech city with an alerts source', () => {
        const city = CITY_FACTS.idzk;
        expect(city.country).toBe('CZ');
        expect(city.hasAlerts).toBe(true);
    });

    test('should return departures for a station', async ({ request }) => {
        const data = await liveBody<{ departures: unknown[] }>(await request.get(`/api/idzk/departures?stopId=${STATION_ID}`));
        if (data) expect(Array.isArray(data.departures)).toBe(true);
    });

    test('should return a vehicle collection', async ({ request }) => {
        const data = await liveBody<{ type: string; features: unknown[] }>(await request.get('/api/idzk/vehicles'));
        if (!data) return;
        expect(data.type).toBe('FeatureCollection');
        expect(Array.isArray(data.features)).toBe(true);
        // The collection may legitimately be empty overnight.
    });

    test('should return an alerts payload', async ({ request }) => {
        const data = await liveBody<{ alerts: unknown[] }>(await request.get('/api/idzk/alerts'));
        if (data) expect(Array.isArray(data.alerts)).toBe(true);
    });
});

test.describe('Zlínský kraj (IDZK) in the app', () => {
    test('is offered in the city switcher without a beta link', async ({ page }) => {
        await page.addInitScript(() => {
            window.localStorage.setItem('departs-preferences', JSON.stringify({ state: { hasSeenWelcome: true, selectedCity: 'brno' }, version: 0 }));
        });
        await page.goto('/brno');
        await page.getByTestId('map-city-switcher-btn').click();
        await expect(page.getByRole('button', { name: /Zlín/ })).toBeVisible({ timeout: 15000 });
        await expect(page.getByText('Integrovaná doprava Zlínského kraje')).toBeVisible();
    });
});
