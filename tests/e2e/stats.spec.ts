import { test, expect } from '@playwright/test';

const vehicle = (id: string, line: string, lon: number) => ({
    type: 'Feature',
    geometry: { type: 'Point', coordinates: [lon, 50.08] },
    properties: {
        vehicle_id: id, gtfs_trip_id: `trip-${id}`, route_short_name: line, route_type: 'tram', route_color: '#7A0603',
        delay: 60, state_position: 'on_track', bearing: 0, last_updated: new Date().toISOString(),
    },
});

test.describe('Statistics', () => {
    test('a busiest line opens the map filtered to it', async ({ page }) => {
        await page.addInitScript(() => {
            window.localStorage.setItem('departs-preferences', JSON.stringify({ state: { hasSeenWelcome: true, selectedCity: 'prague' }, version: 0 }));
        });
        const features = [vehicle('1', '22', 14.42), vehicle('2', '22', 14.43), vehicle('3', '9', 14.44)];
        await page.route('**/api/*/vehicles*', route => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ type: 'FeatureCollection', features }) }));

        await page.goto('/prague/stats');
        const card = page.locator('[data-slot="card"]').filter({ hasText: 'Busiest Lines' });
        await card.getByRole('button').filter({ hasText: '2 cars' }).evaluate(row => (row as HTMLButtonElement).click());

        await expect(page).not.toHaveURL(/\/stats/);
        await expect(page.getByText('on the map')).toBeVisible();
    });
});
