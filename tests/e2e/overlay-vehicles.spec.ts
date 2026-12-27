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

    // Line 617: one network's position of the bus was minutes old, before a bend.
    test('are drawn once where the selected city reports them too', async ({ page }) => {
        const ZOOM = 14;
        await page.addInitScript(([lng, lat, zoom]) => {
            window.localStorage.setItem('departs-preferences', JSON.stringify({ state: { hasSeenWelcome: true, selectedCity: 'brno' }, version: 0 }));
            window.localStorage.setItem('departs-last-view', JSON.stringify({ state: { savedCamera: { lat, lng, zoom }, savedCameraAt: Date.now() }, version: 1 }));
        }, [...SLAPANICE, ZOOM]);
        await mockCoverage(page, 'brno', SLAPANICE);
        await mockCoverage(page, 'idzk', SLAPANICE);
        /** The place `px` screen pixels below the middle of the map. */
        const below = (px: number): [number, number] => {
            const degPerPx = 360 / (512 * 2 ** ZOOM);
            return [SLAPANICE[0], SLAPANICE[1] - px * degPerPx * Math.cos(SLAPANICE[1] * Math.PI / 180)];
        };
        const bus = (trip: string, line: string, coordinates: [number, number], bearing: number) =>
            ({ type: 'Feature', geometry: { type: 'Point', coordinates }, properties: { gtfs_trip_id: trip, vehicle_id: trip, route_short_name: line, route_type: 'bus', delay: 60, state_position: 'on_track', bearing } });
        const fleets: Record<string, object[]> = {
            brno: [bus('brno-303', '303', below(0), 100)],
            idzk: [bus('idzk-303', '303', below(-120), 5), bus('idzk-303-passing', '303', below(180), 280), bus('idzk-990', '990', below(100), 5)],
        };
        await page.route('**/api/*/vehicles*', route => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ type: 'FeatureCollection', features: fleets[new URL(route.request().url()).pathname.split('/')[2]] ?? [], status: 'ok' }) }));
        await page.goto('/brno?beta=idzk');

        const map = (await page.locator('.maplibregl-canvas').boundingBox())!;
        /** Whether a vehicle is drawn there, told by the pointer over it, as the map is a canvas. */
        const isVehicleAt = async (px: number) => {
            await page.mouse.move(map.x + map.width / 2 + 250, map.y + map.height / 2);
            await page.mouse.move(map.x + map.width / 2, map.y + map.height / 2 + px);
            await page.waitForTimeout(150);
            return page.locator('.maplibregl-canvas').evaluate(canvas => getComputedStyle(canvas).cursor === 'pointer');
        };
        await expect.poll(() => isVehicleAt(100), { timeout: 30000 }).toBe(true);
        expect(await isVehicleAt(0)).toBe(true);
        expect(await isVehicleAt(180)).toBe(true);
        expect(await isVehicleAt(-120)).toBe(false);
    });
});
