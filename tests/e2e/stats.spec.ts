import { test, expect, type Page } from '../fixtures/test';
import { mockCoverage } from '../fixtures/stops';

const vehicle = (id: string, line: string, lon: number) => ({
    type: 'Feature',
    geometry: { type: 'Point', coordinates: [lon, 50.08] },
    properties: {
        vehicle_id: id, gtfs_trip_id: `trip-${id}`, route_short_name: line, route_type: 'tram', route_color: '#7A0603',
        delay: 60, state_position: 'on_track', bearing: 0, last_updated: new Date().toISOString(),
    },
});

/** Brno's main station, which IDS JMK and IDZK both serve. */
const HLAVNI: [number, number] = [16.6126, 49.1906];

/** Brno's region with a vehicle of each network; `idzkStatus` is what IDZK's feed reports. */
const mockTwoNetworks = async (page: Page, idzkStatus = 'ok') => {
    await page.addInitScript(() => {
        window.localStorage.setItem('departs-preferences', JSON.stringify({ state: { hasSeenWelcome: true, selectedCity: 'brno' }, version: 0 }));
    });
    await mockCoverage(page, 'brno', HLAVNI);
    await mockCoverage(page, 'idzk', HLAVNI);
    await page.route('**/api/*/vehicles*', route => {
        const isNeighbour = new URL(route.request().url()).pathname.includes('/idzk/');
        const features = [isNeighbour ? vehicle('7001', '20', 16.61) : vehicle('8001', '31', 16.62)];
        return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ type: 'FeatureCollection', features, status: isNeighbour ? idzkStatus : 'ok' }) });
    });
};

const pickScope = async (page: Page, scope: string) => {
    await page.getByTestId('title-menu').click();
    await page.getByRole('menuitemradio', { name: scope }).click();
};

test.describe('Statistics', () => {
    test('a busiest line opens the map filtered to it', async ({ page }) => {
        await page.addInitScript(() => {
            window.localStorage.setItem('departs-preferences', JSON.stringify({ state: { hasSeenWelcome: true, selectedCity: 'prague' }, version: 0 }));
        });
        const features = [vehicle('1', '22', 14.42), vehicle('2', '22', 14.43), vehicle('3', '9', 14.44)];
        await page.route('**/api/*/vehicles*', route => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ type: 'FeatureCollection', features }) }));

        await page.goto('/prague/stats');
        const card = page.locator('[data-slot="card"]').filter({ hasText: 'Busiest Lines' });
        await card.getByRole('button').filter({ hasText: '2 cars' }).click();

        await expect(page).not.toHaveURL(/\/stats/);
        await expect(page.getByText('on the map')).toBeVisible();
    });

    // Zoomed out this far, the map holds whole fleets, whatever part of them it shows.
    test('on screen counts only the vehicles in the view, also zoomed far out', async ({ page }) => {
        await mockTwoNetworks(page);
        await page.addInitScript(([lng, lat]) => {
            window.localStorage.setItem('departs-last-view', JSON.stringify({ state: { savedCamera: { lat, lng, zoom: 8.5 }, savedCameraAt: Date.now() }, version: 1 }));
        }, HLAVNI);
        const at = (id: string, coordinates: [number, number]) => ({ ...vehicle(id, '31', 0), geometry: { type: 'Point', coordinates } });
        await page.route('**/api/brno/vehicles*', route => {
            const features = [at('1', HLAVNI), at('2', [14.42, 50.08]), at('3', [14.43, 50.08])];
            return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ type: 'FeatureCollection', features, status: 'ok' }) });
        });
        await page.route('**/api/idzk/vehicles*', route => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ type: 'FeatureCollection', features: [], status: 'ok' }) }));

        await page.goto('/brno/stats');
        await page.getByTestId('title-menu').click();
        await expect(page.getByRole('menuitemradio', { name: 'IDS JMK' })).toContainText('3', { timeout: 20000 });
        await expect(page.getByRole('menuitemradio', { name: 'On Screen' })).toContainText(/On Screen\s*1$/);
    });

    test('the vehicle list switches to a neighbour in view and opens its vehicle there', async ({ page }) => {
        await mockTwoNetworks(page);

        await page.goto('/brno/stats?beta=idzk');
        await page.getByRole('tab', { name: 'Vehicle List' }).click();
        const own = page.getByRole('button').filter({ hasText: '#8001' });
        const neighbours = page.getByRole('button').filter({ hasText: '#7001' });
        await pickScope(page, 'IDS JMK');
        await expect(own).toBeVisible({ timeout: 30000 });
        await expect(neighbours).toHaveCount(0);

        await pickScope(page, 'IDZK');
        await expect(own).toHaveCount(0);
        await neighbours.click();
        await expect(page).toHaveURL(/\/idzk\/trip\/trip-7001\/7001/, { timeout: 15000 });
    });

    test('a neighbour still loading never shows the previous network\'s vehicles', async ({ page }) => {
        await mockTwoNetworks(page);
        await page.route('**/api/idzk/vehicles*', () => { /* never answered */ });

        await page.goto('/brno/stats?beta=idzk');
        await page.getByRole('tab', { name: 'Vehicle List' }).click();
        const own = page.getByRole('button').filter({ hasText: '#8001' });
        await pickScope(page, 'IDS JMK');
        await expect(own).toBeVisible({ timeout: 30000 });

        await pickScope(page, 'IDZK');
        await expect(page.getByTestId('title-menu')).toContainText('IDZK');
        // Short: the request timing out would empty the list by itself.
        await expect(own).toHaveCount(0, { timeout: 1000 });
    });

    test('finds a vehicle by its line or number and filters by mode', async ({ page }) => {
        await mockTwoNetworks(page);

        await page.goto('/brno/stats?beta=idzk');
        await page.getByRole('tab', { name: 'Vehicle List' }).click();
        await pickScope(page, 'IDS JMK');
        const own = page.getByRole('button').filter({ hasText: '#8001' });
        await expect(own).toBeVisible({ timeout: 30000 });

        const search = page.getByPlaceholder('Line or vehicle number');
        await search.fill('31');
        await expect(own).toBeVisible();
        await search.fill('999');
        await expect(own).toHaveCount(0);
        await search.fill('800');
        await expect(own).toBeVisible();

        await page.getByRole('button', { name: 'Vehicle type' }).click();
        await page.getByRole('menuitemradio', { name: /Tram/ }).click();
        const picked = page.getByRole('button', { name: /^Clear filter: / });
        // The field's icon leads to its text, not to the filter's button before it.
        await page.getByRole('searchbox', { name: 'Line or vehicle number' }).locator('xpath=ancestor::label').locator('svg').first().click();
        await expect(page.getByRole('searchbox', { name: 'Line or vehicle number' })).toBeFocused();
        await expect(picked).toBeVisible();
        await picked.click();
        await expect(picked).toHaveCount(0);
        await expect(own).toBeVisible();
    });
});

test.describe('The biggest delays', () => {
    test('show the next network\'s though the type picked in the last one does not run there', async ({ page }) => {
        await mockTwoNetworks(page);
        const late = (id: string, route_type: string) => {
            const { properties, ...feature } = vehicle(id, id, 16.61);
            return { ...feature, properties: { ...properties, route_type, delay: 900 } };
        };
        await page.route('**/api/*/vehicles*', route => {
            const features = new URL(route.request().url()).pathname.includes('/idzk/') ? [late('71', 'bus')] : [late('81', 'tram'), late('82', 'bus')];
            return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ type: 'FeatureCollection', features, status: 'ok' }) });
        });

        await page.goto('/brno/stats?beta=idzk');
        await pickScope(page, 'IDS JMK');
        const card = page.locator('[data-slot="card"]').filter({ hasText: 'Biggest Delays' });
        await card.getByRole('button', { name: 'Tram' }).click({ timeout: 30000 });
        await expect(card.getByRole('button').filter({ hasText: '#82' })).toHaveCount(0);

        await pickScope(page, 'IDZK');
        await expect(card.getByRole('button').filter({ hasText: '#71' })).toBeVisible({ timeout: 15000 });
    });
});

test.describe('System status', () => {
    test('names each network on the map with the state of its own data', async ({ page }) => {
        await mockTwoNetworks(page, 'upstream_offline');

        await page.goto('/brno?beta=idzk');
        await page.getByTestId('live-status').getByRole('button').click();

        await expect(page.getByTestId('status-network-brno')).toContainText('IDS Jihomoravského kraje');
        await expect(page.getByTestId('status-network-brno')).toContainText('Live');
        await expect(page.getByTestId('status-network-idzk')).toContainText('Source Offline', { timeout: 30000 });
    });

    test('calls no network live while the device is offline', async ({ page, context }) => {
        await mockTwoNetworks(page);

        await page.goto('/brno?beta=idzk');
        await page.getByTestId('live-status').getByRole('button').click();
        await expect(page.getByTestId('status-network-idzk')).toContainText('Live', { timeout: 30000 });

        await context.setOffline(true);
        await expect(page.getByTestId('status-network-brno')).toContainText('Offline');
        await expect(page.getByTestId('status-network-idzk')).toContainText('Offline');
    });
});
