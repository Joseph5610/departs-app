import { test, expect } from '@playwright/test';
import { mockCoverage } from '../fixtures/stops';
import { E2E_BUILD } from '../fixtures/staticData';

const vehicle = (city: string, id: string, line: string, [lon, lat]: [number, number]) => ({
    type: 'Feature',
    geometry: { type: 'Point', coordinates: [lon, lat] },
    properties: {
        vehicle_id: `${city}-${id}`, gtfs_trip_id: `${city}-trip-${id}`, route_short_name: line, route_type: 'bus', route_color: '#1E73BE',
        delay: 60, state_position: 'on_track', bearing: 0, last_updated: new Date().toISOString(),
    },
});

const CITIES: Array<{ slug: string; network: string; center: [number, number] }> = [
    { slug: 'presov', network: 'MHD Prešov', center: [21.2393, 48.9985] },
    { slug: 'jihlava', network: 'MHD Jihlava', center: [15.5911, 49.3961] },
];

const BRNO: [number, number] = [16.6068, 49.1951];

test.describe('A city\'s own fleet', () => {
    for (const { slug, network, center } of CITIES) {
        // Its fleet comes in the one poll with any other network's in view, and is shown live.
        test(`shows ${slug}'s vehicles live`, async ({ page }) => {
            await page.addInitScript(([city, lng, lat]) => {
                window.localStorage.setItem('departs-preferences', JSON.stringify({ state: { hasSeenWelcome: true, selectedCity: city }, version: 0 }));
                window.localStorage.setItem('departs-last-view', JSON.stringify({ state: { savedCamera: { lat, lng, zoom: 13 }, savedCameraAt: Date.now() }, version: 1 }));
            }, [slug, center[0], center[1]] as const);
            await page.route('**/api/*/vehicles*', route => {
                const city = new URL(route.request().url()).pathname.split('/')[2];
                const features = city === slug ? [vehicle(slug, '1', '7', center), vehicle(slug, '2', '7', [center[0] + 0.002, center[1]])] : [];
                return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ type: 'FeatureCollection', features, status: 'ok', last_updated: new Date().toISOString() }) });
            });

            await page.goto(`/${slug}`);
            await expect(page.getByTestId('live-status')).toContainText('Live', { timeout: 20_000 });

            await page.getByRole('button', { name: 'Network Stats' }).click();
            const card = page.locator('[data-slot="card"]').filter({ hasText: 'Busiest Lines' });
            await expect(card.getByRole('button').filter({ hasText: '2 cars' })).toBeVisible({ timeout: 20_000 });
        });

        // Picked over another city, its own fleet replaces that one's in the poll.
        test(`shows ${slug}'s vehicles live once switched to from Brno`, async ({ page }) => {
            await page.addInitScript(([lng, lat]) => {
                window.localStorage.setItem('departs-preferences', JSON.stringify({ state: { hasSeenWelcome: true, selectedCity: 'brno' }, version: 0 }));
                window.localStorage.setItem('departs-last-view', JSON.stringify({ state: { savedCamera: { lat, lng, zoom: 13 }, savedCameraAt: Date.now() }, version: 1 }));
            }, BRNO);
            await page.route('**/api/*/vehicles*', route => {
                const city = new URL(route.request().url()).pathname.split('/')[2];
                const features = city === slug ? [vehicle(slug, '1', '7', center), vehicle(slug, '2', '7', [center[0] + 0.002, center[1]])] : [];
                return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ type: 'FeatureCollection', features, status: 'ok', last_updated: new Date().toISOString() }) });
            });

            // Brno's published build may report a failure, which would outrank Live; this test is about the poll.
            await page.route(/\/brno\/current\.json(\?|$)/, route => route.fulfill({
                headers: { 'Access-Control-Allow-Origin': '*' },
                contentType: 'application/json',
                body: JSON.stringify({ build: E2E_BUILD }),
            }));
            await page.goto(`/brno?beta=${slug}`);
            await expect(page.getByTestId('live-status')).toContainText('Live', { timeout: 20_000 });
            await page.getByTestId('map-city-switcher-btn').click();
            await page.getByText(network).first().click();
            await expect(page).toHaveURL(new RegExp(`/${slug}`));
            await page.waitForTimeout(5_000);
            await expect(page.getByTestId('live-status')).toContainText('Live', { timeout: 20_000 });

            await page.getByRole('button', { name: 'Network Stats' }).click();
            const card = page.locator('[data-slot="card"]').filter({ hasText: 'Busiest Lines' });
            await expect(card.getByRole('button').filter({ hasText: '2 cars' })).toBeVisible({ timeout: 20_000 });
        });
    }

    // Each network is its own poll: one that never answers must not hold the selected city's next refresh.
    test('refreshes jihlava on time while the other networks in view hang', async ({ page }) => {
        const center: [number, number] = [15.5911, 49.3961];
        await page.addInitScript(([lng, lat]) => {
            window.localStorage.setItem('departs-preferences', JSON.stringify({ state: { hasSeenWelcome: true, selectedCity: 'jihlava' }, version: 0 }));
            window.localStorage.setItem('departs-last-view', JSON.stringify({ state: { savedCamera: { lat, lng, zoom: 13 }, savedCameraAt: Date.now() }, version: 1 }));
        }, center);
        for (const city of ['jihlava', 'brno', 'idzk']) await mockCoverage(page, city, center);
        let polls = 0;
        await page.route('**/api/*/vehicles*', route => {
            const city = new URL(route.request().url()).pathname.split('/')[2];
            if (city !== 'jihlava') return new Promise<void>(() => undefined);
            polls += 1;
            const features = Array.from({ length: polls + 1 }, (_, i) => vehicle('jihlava', String(i), '7', [center[0] + i * 0.002, center[1]]));
            return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ type: 'FeatureCollection', features, status: 'ok', last_updated: new Date().toISOString() }) });
        });

        await page.goto('/jihlava');
        await expect(page.getByTestId('live-status')).toContainText('Live', { timeout: 20_000 });
        await page.getByRole('button', { name: 'Network Stats' }).click();
        const card = page.locator('[data-slot="card"]').filter({ hasText: 'Busiest Lines' });
        await expect(card.getByRole('button').filter({ hasText: '2 cars' })).toBeVisible({ timeout: 10_000 });
        // The next poll lands one refresh interval (10 s) later, not after the hanging networks time out.
        await expect(card.getByRole('button').filter({ hasText: '3 cars' })).toBeVisible({ timeout: 14_000 });
        await expect(page.getByTestId('live-status')).toContainText('Live');
    });
});
