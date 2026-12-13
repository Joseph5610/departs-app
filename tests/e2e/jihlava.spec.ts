import { test, expect } from '@playwright/test';

test.describe('Jihlava (DPMJ) in the app', () => {
    test('is listed as a Czech city with its closures as alerts', async ({ request }) => {
        const res = await request.get('/api/cities');
        expect(res.ok()).toBeTruthy();
        const { cities } = await res.json();
        const jihlava = cities.find((c: { slug: string }) => c.slug === 'jihlava');
        expect(jihlava).toBeDefined();
        expect(jihlava.country).toBe('CZ');
        expect(jihlava.hasAlerts).toBe(true);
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
