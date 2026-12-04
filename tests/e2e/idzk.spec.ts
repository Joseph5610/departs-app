import { test, expect } from '@playwright/test';
import { FRONTEND_CITIES_CONFIG } from '../../src/config/cities';

/** Zlín, aut.nádr. A fixed id: CI must not fetch data.departs.app itself, where Bot Fight Mode challenges runner IPs. */
const STATION_ID = 'ST41994';

test.describe('Zlínský kraj (IDZK) Backend API tests', () => {
    test.skip(!FRONTEND_CITIES_CONFIG['idzk'], 'IDZK support is currently disabled in config');

    test('should be listed as a Czech city with an alerts source', async ({ request }) => {
        const res = await request.get('/api/cities');
        expect(res.ok()).toBeTruthy();

        const { cities } = await res.json();
        const idzk = cities.find((c: { slug: string }) => c.slug === 'idzk');
        expect(idzk).toBeDefined();
        expect(idzk.country).toBe('CZ');
        expect(idzk.hasAlerts).toBe(true);
    });

    test('should return departures for a station', async ({ request }) => {
        const res = await request.get(`/api/idzk/departures?stopId=${STATION_ID}`);
        expect(res.ok()).toBeTruthy();
        expect(Array.isArray((await res.json()).departures)).toBe(true);
    });

    test('should return a vehicle collection', async ({ request }) => {
        const res = await request.get('/api/idzk/vehicles');
        expect(res.ok()).toBeTruthy();

        const data = await res.json();
        expect(data.type).toBe('FeatureCollection');
        expect(Array.isArray(data.features)).toBe(true);
        // The collection may legitimately be empty overnight.
    });

    test('should return an alerts payload', async ({ request }) => {
        const res = await request.get('/api/idzk/alerts');
        expect(res.ok()).toBeTruthy();
        expect(Array.isArray((await res.json()).alerts)).toBe(true);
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
