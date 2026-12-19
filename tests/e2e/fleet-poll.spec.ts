import { test, expect } from '@playwright/test';

test.describe('Fleet poll', () => {
    // A refetch out of the interval's step left the countdown at 0 until the next tick.
    test('fetches the fleet once per refresh interval as the map pans, the page regains focus and more screens read it', async ({ page }) => {
        test.setTimeout(60_000);
        await page.addInitScript(() => {
            window.localStorage.setItem('departs-preferences', JSON.stringify({ state: { hasSeenWelcome: true, selectedCity: 'prague', refreshIntervalS: 10 }, version: 0 }));
        });
        await page.route('**/api/*/vehicles*', route => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ type: 'FeatureCollection', features: [], status: 'ok' }) }));
        const polls: number[] = [];
        page.on('request', request => {
            const url = new URL(request.url());
            if (url.pathname === '/api/prague/vehicles') polls.push(Date.now());
        });

        await page.goto('/prague');
        await expect.poll(() => polls.length).toBeGreaterThan(0);
        await page.waitForTimeout(2_000);
        const map = (await page.locator('canvas').first().boundingBox())!;
        await page.mouse.move(map.x + map.width / 2, map.y + map.height / 2);
        await page.mouse.down();
        await page.mouse.move(map.x + map.width / 2 + 300, map.y + map.height / 2, { steps: 10 });
        await page.mouse.up();
        await page.waitForTimeout(1_000);
        await page.getByRole('button', { name: 'Network Stats' }).click();
        await expect(page).toHaveURL(/\/stats/);
        await page.waitForTimeout(3_000);
        // Coming back to the page, as from the developer tools or another window, mid-interval.
        await page.evaluate(() => window.dispatchEvent(new Event('visibilitychange')));
        await page.waitForTimeout(17_000);

        const gaps = polls.slice(1).map((at, i) => at - polls[i]);
        for (const gap of gaps) expect(gap).toBeGreaterThan(9_000);
        // Counted against the time the run really took, as a slow machine takes longer to get here.
        expect(polls.length).toBeLessThanOrEqual(Math.floor((Date.now() - polls[0]) / 10_000) + 1);
    });
});
