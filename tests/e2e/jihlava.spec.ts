import { test, expect } from '@playwright/test';
import { CITY_FACTS } from '../../shared/cities';

test.describe('Jihlava (DPMJ) in the app', () => {
    test('is listed as a Czech city with its closures as alerts', () => {
        const city = CITY_FACTS.jihlava;
        expect(city.country).toBe('CZ');
        expect(city.hasAlerts).toBe(true);
        expect(city.isHidden).toBe(true);
    });

    test('is kept out of the city switcher until unlocked with ?beta=jihlava', async ({ page }) => {
        await page.addInitScript(() => {
            window.localStorage.setItem('departs-preferences', JSON.stringify({ state: { hasSeenWelcome: true, selectedCity: 'brno' }, version: 0 }));
        });
        await page.goto('/brno');
        await page.getByTestId('map-city-switcher-btn').click();
        await expect(page.getByText('MHD Prešov').first()).toBeVisible({ timeout: 15000 });
        await expect(page.getByText('MHD Jihlava')).toHaveCount(0);

        await page.goto('/brno?beta=jihlava');
        await page.getByTestId('map-city-switcher-btn').click();
        await expect(page.getByText('MHD Jihlava').first()).toBeVisible({ timeout: 15000 });
    });
});
