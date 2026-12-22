import { test, expect, type Page } from '@playwright/test';
import { hlavniNadrazi, mockStops } from '../fixtures/stops';

const openPrague = async (page: Page, path: string) => {
    await page.addInitScript(() => window.localStorage.setItem('departs-preferences', JSON.stringify({
        state: { hasSeenWelcome: true, selectedCity: 'prague' }, version: 0,
    })));
    await mockStops(page, hlavniNadrazi());
    const when = new Date(Date.now() + 600_000).toISOString();
    await page.route('**/api/*/departures*', route => route.fulfill({
        json: { departures: [{ tripId: 'trip-1', vehicleId: 'veh-1', line: 'C', headsign: 'Letňany', type: 'metro', scheduled: when, timestamp: when, delay: 0 }] },
    }));
    await page.route('**/api/*/vehicle-detail*', route => (route.request().url().includes('trip-1')
        ? route.fulfill({ json: { gtfs_trip_id: 'trip-1', vehicle_id: 'veh-1', route_short_name: 'C', trip_headsign: 'Letňany', route_type: 'metro', stop_times: { features: [] } } })
        : route.fulfill({ status: 404, json: { error: 'not found' } })));
    await page.goto(path);
};

test.describe('Keyboard and screen reader access', () => {
    test('focus follows into an opened trip and back to its departure', async ({ page }) => {
        await openPrague(page, '/prague/stop/U1111Z1P');
        const row = page.getByTestId('departure-item-trip-1');
        await row.focus();
        await page.keyboard.press('Enter');
        await expect(page.getByTestId('detail-panel').getByRole('heading', { level: 2 }).first()).toBeFocused();
        await page.goBack();
        await expect(row).toBeFocused();
    });

    test('an unknown trip offers the way back to the map', async ({ page }) => {
        await openPrague(page, '/prague/trip/gone');
        const back = page.getByTestId('detail-panel').getByRole('button', { name: /Back to the map|Zpět na mapu/ });
        await expect(back).toBeVisible();
        await expect(page.getByTestId('sheet-toolbar')).toHaveCount(0);
        await back.click();
        await expect(page.getByTestId('detail-panel')).toHaveCount(0);
    });

    test('the closed phone search takes no focus, and closing it returns to its button', async ({ page }) => {
        await page.setViewportSize({ width: 390, height: 844 });
        await openPrague(page, '/prague');
        const trigger = page.getByTestId('search-trigger');
        await expect(page.getByTestId('search-input')).toHaveAttribute('tabindex', '-1');
        await trigger.click();
        await expect(page.getByTestId('search-input')).toBeFocused();
        await page.keyboard.press('Escape');
        await expect(trigger).toBeFocused();
    });
});
