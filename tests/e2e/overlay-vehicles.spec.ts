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

    // From Šlapanice IDZK's reach is in view but none of its vehicles is.
    test('are polled less often while none of them is near the view', async ({ page }) => {
        test.setTimeout(70_000);
        await page.addInitScript(([lng, lat]) => {
            window.localStorage.setItem('departs-preferences', JSON.stringify({ state: { hasSeenWelcome: true, selectedCity: 'brno', refreshIntervalS: 10 }, version: 0 }));
            window.localStorage.setItem('departs-last-view', JSON.stringify({ state: { savedCamera: { lat, lng, zoom: 14 }, savedCameraAt: Date.now() }, version: 1 }));
        }, SLAPANICE);
        await mockCoverage(page, 'brno', HLAVNI);
        await mockCoverage(page, 'idzk', HLAVNI, ZLIN);
        const polls: Record<string, number> = {};
        await page.route('**/api/*/vehicles*', route => {
            const city = new URL(route.request().url()).pathname.split('/')[2];
            polls[city] = (polls[city] ?? 0) + 1;
            const features = [{ type: 'Feature', geometry: { type: 'Point', coordinates: city === 'idzk' ? ZLIN : HLAVNI }, properties: { gtfs_trip_id: `${city}-1`, vehicle_id: '1', route_short_name: '1', route_type: 'bus', delay: 0, state_position: 'on_track', bearing: 0 } }];
            return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ type: 'FeatureCollection', features, status: 'ok' }) });
        });

        await page.goto('/brno?beta=idzk');
        await expect.poll(() => polls.idzk ?? 0, { timeout: 30000 }).toBe(1);
        const before = polls.brno;
        await page.waitForTimeout(23_000);

        expect(polls.brno - before).toBeGreaterThanOrEqual(2);
        expect(polls.idzk).toBe(1);
    });
});
