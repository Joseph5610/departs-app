import { test, expect } from '@playwright/test';
import { CITY_FACTS } from '../../shared/cities';

test.describe('Jihlava (DPMJ) in the app', () => {
    test('is listed as a Czech city with its closures as alerts', () => {
        const city = CITY_FACTS.jihlava;
        expect(city.country).toBe('CZ');
        expect(city.hasAlerts).toBe(true);
    });

    test('is offered in the city switcher', async ({ page }) => {
        await page.addInitScript(() => {
            window.localStorage.setItem('departs-preferences', JSON.stringify({ state: { hasSeenWelcome: true, selectedCity: 'brno' }, version: 0 }));
        });
        await page.goto('/brno');
        await page.getByTestId('map-city-switcher-btn').click();
        await expect(page.getByText('MHD Jihlava').first()).toBeVisible({ timeout: 15000 });
    });
});
