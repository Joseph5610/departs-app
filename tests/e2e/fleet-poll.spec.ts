import { test, expect } from '@playwright/test';
import { routeFleets } from '../fixtures/vehicles';

test.describe('Fleet poll', () => {
    // A refetch out of the interval's step left the countdown at 0 until the next tick.
    test('fetches the fleet once per refresh interval as the page regains focus and more screens read it', async ({ page }) => {
        test.setTimeout(60_000);
        await page.addInitScript(() => {
            window.localStorage.setItem('departs-preferences', JSON.stringify({ state: { hasSeenWelcome: true, selectedCity: 'prague', refreshIntervalS: 10 }, version: 0 }));
        });
        await routeFleets(page);
        const polls: number[] = [];
        page.on('request', request => {
            const url = new URL(request.url());
            // The selected city's fleet; a recut of the other networks between polls does not count.
            if (url.pathname === '/api/vehicles' && url.searchParams.get('regions')?.split(',').includes('prague')) polls.push(Date.now());
        });

        await page.goto('/prague');
        await expect.poll(() => polls.length).toBeGreaterThan(0);
        await page.waitForTimeout(3_000);
        await page.getByRole('button', { name: 'Network Stats' }).click();
        await expect(page).toHaveURL(/\/stats/);
        await page.waitForTimeout(3_000);
        // Coming back to the page, as from the developer tools or another window, mid-interval.
        await page.evaluate(() => window.dispatchEvent(new Event('visibilitychange')));
        await page.waitForTimeout(17_000);

        const gaps = polls.slice(1).map((at, i) => at - polls[i]);
        expect(polls.length).toBeLessThanOrEqual(3);
        for (const gap of gaps) expect(gap).toBeGreaterThan(9_000);
    });
});
