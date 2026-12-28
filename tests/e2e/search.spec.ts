import { test, expect } from '../fixtures/test';
import { hlavniNadrazi, mockStops } from '../fixtures/stops';
import { MapPage } from '../page-objects/MapPage';
import { SearchPage } from '../page-objects/SearchPage';

test.describe('Search tests', () => {
    test('should search for a line and open it', async ({ page }) => {
        const mapPage = new MapPage(page);
        const searchPage = new SearchPage(page);

        await mockStops(page, hlavniNadrazi({ 1: { name: '1', type: 'tram', route_color: 'C0115E' } }));
        await mapPage.goto();
        await expect(mapPage.mapControls).toBeVisible({ timeout: 15000 });

        // Search for a line (e.g., '1')
        await searchPage.search('1');
        
        // Wait for results
        const lineItem = page.getByTestId('search-item-line-1');
        await expect(lineItem).toBeVisible();
        
        // Click the line
        await lineItem.click();
        
        await expect(page.getByTestId('search-line-filter')).toContainText('1');
    });

    test('should clear the recent searches from the desktop dropdown and undo it', async ({ page }) => {
        await page.setViewportSize({ width: 1280, height: 400 });
        await page.addInitScript(() => localStorage.setItem('departs-preferences', JSON.stringify({
            state: { hasSeenWelcome: true, selectedCity: 'prague', searchHistory: Array.from({ length: 5 }, (_, i) => ({ type: 'line', lines: [String(i + 1)], city: 'prague', timestamp: 1 })) },
            version: 0,
        })));
        await page.goto('/');
        await page.getByTestId('search-input').click();
        const rows = page.getByRole('option');
        const count = await rows.count();
        expect(count).toBeGreaterThan(1);

        // The arrow keys still bring the highlighted row into view.
        await page.keyboard.press('ArrowUp');
        await page.keyboard.press('ArrowUp');
        await expect(page.locator('[role=option][data-highlighted]')).toBeInViewport();

        const clear = page.getByTestId('search-clear-history');
        await clear.click();
        await expect(rows).toHaveCount(0);
        // Without waiting for the toast to settle: on a slow machine it closes first.
        await page.getByRole('button', { name: 'Undo' }).dispatchEvent('click');
        await page.getByTestId('search-input').click();
        await expect(rows).toHaveCount(count);
    });
});
