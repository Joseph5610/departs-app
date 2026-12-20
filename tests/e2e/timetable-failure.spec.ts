import { test, expect } from '@playwright/test';

const BRNO: [number, number] = [16.6068, 49.1951];

test.describe('A city whose timetables stopped updating', () => {
    // The failed build is why the live feed is down too, so it outranks Source Offline.
    test('says so in the status pill and explains why in the status modal', async ({ page }) => {
        await page.addInitScript(([lng, lat]) => {
            window.localStorage.setItem('departs-preferences', JSON.stringify({ state: { hasSeenWelcome: true, selectedCity: 'brno' }, version: 0 }));
            window.localStorage.setItem('departs-last-view', JSON.stringify({ state: { savedCamera: { lat, lng, zoom: 13 }, savedCameraAt: Date.now() }, version: 1 }));
        }, BRNO);
        await page.route(/\/brno\/current\.json(\?|$)/, async route => {
            const published = await (await route.fetch()).json() as Record<string, unknown>;
            await route.fulfill({
                headers: { 'Access-Control-Allow-Origin': '*' },
                contentType: 'application/json',
                body: JSON.stringify({ ...published, failure: { code: 'source_broken', detail: 'trips.txt missing from GTFS zip', since: '2026-12-19T02:21:30Z' } }),
            });
        });
        await page.route('**/api/*/vehicles*', route => route.fulfill({
            status: 200,
            contentType: 'application/json',
            body: JSON.stringify({ type: 'FeatureCollection', features: [], status: 'upstream_offline', last_updated: new Date().toISOString() }),
        }));

        await page.goto('/brno');
        const pill = page.getByTestId('live-status');
        await expect(pill).toContainText('No Timetables', { timeout: 20_000 });

        await pill.getByRole('button').click();
        const notice = page.getByTestId('timetable-failure');
        await expect(notice).toContainText('The operator published broken timetable data.');
        await expect(notice).toContainText('trips.txt missing from GTFS zip');
    });
});
