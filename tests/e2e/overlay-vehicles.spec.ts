import { test, expect } from '../fixtures/test';
import { mockCityStops, mockCoverage } from '../fixtures/stops';

/** Brno's main station, where IDZK's buses to Zlín also stop. */
const HLAVNI: [number, number] = [16.6126, 49.1906];
/** Šlapanice on the D1, where IDZK's buses pass without a stop of their own. */
const SLAPANICE: [number, number] = [16.7271, 49.1680];
/** Zlín, IDZK's home. */
const ZLIN: [number, number] = [17.6667, 49.2265];

test.describe('Vehicles of another network', () => {
    // Its buses run between its stops, so its fleet comes with the selected city's where the view lies between them.
    test('are polled with the selected city\'s fleet between their stops', async ({ page }) => {
        await page.addInitScript(([lng, lat]) => {
            window.localStorage.setItem('departs-preferences', JSON.stringify({ state: { hasSeenWelcome: true, selectedCity: 'brno' }, version: 0 }));
            window.localStorage.setItem('departs-last-view', JSON.stringify({ state: { savedCamera: { lat, lng, zoom: 14 }, savedCameraAt: Date.now() }, version: 1 }));
        }, SLAPANICE);
        await mockCityStops(page, 'brno', {
            stations: [{ id: 'U1', name: 'Šlapanice', pos: SLAPANICE }],
            platforms: [{ id: 'U1Z1', station: 'U1', pos: SLAPANICE, code: '1', routes: ['brno-78'] }],
            routes: { 'brno-78': { name: '78', type: 'bus', route_color: '#1E73BE' } },
        });
        await mockCoverage(page, 'brno', HLAVNI);
        await mockCoverage(page, 'idzk', HLAVNI, ZLIN);
        await page.route('**/api/*/vehicles*', route => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ type: 'FeatureCollection', features: [], status: 'ok' }) }));
        const polled = new Set<string>();
        page.on('request', request => {
            const city = new URL(request.url()).pathname.match(/^\/api\/([^/]+)\/vehicles$/)?.[1];
            if (city) polled.add(city);
        });

        await page.goto('/brno?beta=idzk');

        await expect.poll(() => [...polled].sort(), { timeout: 30000 }).toEqual(['brno', 'idzk']);
    });
});
