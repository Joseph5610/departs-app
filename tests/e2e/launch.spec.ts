import { test, expect, type Browser, type Page } from '../fixtures/test';
import { E2E_BUILD, mockDataBuilds } from '../fixtures/staticData';

const BRNO = { latitude: 49.1951, longitude: 16.6068 };
const CELL = 0.01;

/** A coverage file with stops in the one cell holding `point`, so the app knows which city that is. */
const coverageAt = ({ latitude, longitude }: { latitude: number; longitude: number }) => ({
    cell: CELL,
    cells: { [`${Math.floor(longitude / CELL)}|${Math.floor(latitude / CELL)}`]: 50 },
});

/** Every city answers, as the app waits for all of them; the ones the tests don't use have no stops. */
const coverageOf = (city: string) => {
    if (city === 'brno') return coverageAt(BRNO);
    if (city === 'prague') return coverageAt({ latitude: 50.0875, longitude: 14.4212 });
    return { cell: CELL, cells: {} };
};

const open = async (browser: Browser, path: string, { located = true, hangingCoverage, mapStyleAfterMs }: { located?: boolean; hangingCoverage?: string; mapStyleAfterMs?: number } = {}): Promise<Page> => {
    const context = await browser.newContext({
        viewport: { width: 1280, height: 800 },
        ...(located ? { geolocation: BRNO, permissions: ['geolocation'] } : {}),
    });
    const page = await context.newPage();
    await page.addInitScript(() => {
        window.localStorage.setItem('departs-preferences', JSON.stringify({ state: { hasSeenWelcome: true, selectedCity: 'prague' }, version: 0 }));
    });
    if (hangingCoverage) {
        // Never times out, so only the app's own limit on the wait can move the map.
        await page.addInitScript(() => { AbortController.prototype.abort = () => undefined; });
    }
    await mockDataBuilds(page);
    await page.route(new RegExp(`/[^/]+/${E2E_BUILD}/coverage\\.json$`), route => {
        const city = new URL(route.request().url()).pathname.split('/')[1];
        if (city === hangingCoverage) return;
        return route.fulfill({
            status: 200,
            contentType: 'application/json',
            headers: { 'Access-Control-Allow-Origin': '*' },
            body: JSON.stringify(coverageOf(city)),
        });
    });
    if (mapStyleAfterMs) {
        await page.route('**/style.json', async route => {
            await new Promise(resolve => setTimeout(resolve, mapStyleAfterMs));
            await route.fallback();
        });
    }
    await page.route('**/api/*/departures*', route => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ departures: [] }) }));
    await page.goto(path);
    return page;
};

// Opening the app while travelling lands on the rider's city, not the one they last used.
test.describe('Launch', () => {
    test('switches to the city the user is in when location is allowed', async ({ browser }) => {
        const page = await open(browser, '/');
        await expect(page).toHaveURL(/\/brno$/, { timeout: 30000 });
    });

    test('switches to the city the user is in though another city\'s coverage hangs', async ({ browser }) => {
        const page = await open(browser, '/', { hangingCoverage: 'duk' });
        await expect(page).toHaveURL(/\/brno$/, { timeout: 30000 });
    });

    // The position is known before the map has loaded, so the switch happens as the map's other hooks start.
    test('leaves the map on the user when the map loads after their position', async ({ browser }) => {
        const page = await open(browser, '/', { mapStyleAfterMs: 4000 });
        await expect(page).toHaveURL(/\/brno$/, { timeout: 30000 });
        // Longer than a flight to another city's overview takes.
        await page.waitForTimeout(4000);
        const camera = await page.evaluate(() => JSON.parse(localStorage.getItem('departs-last-view')!).state.savedCamera);
        expect(camera.lat).toBeCloseTo(BRNO.latitude, 1);
        expect(camera.lng).toBeCloseTo(BRNO.longitude, 1);
    });

    test('keeps a linked stop in its own city', async ({ browser }) => {
        const page = await open(browser, '/prague/stop/U115Z1P');
        await page.waitForTimeout(5000);
        await expect(page).toHaveURL(/\/prague\/stop\/U115Z1P$/);
    });

    test('opens the selected city without a location, and keeps the camera out of the URL', async ({ browser }) => {
        const page = await open(browser, '/prague', { located: false });
        await expect(page).toHaveURL(/\/$/, { timeout: 30000 });
        const box = (await page.locator('canvas').first().boundingBox())!;
        await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
        await page.mouse.down();
        await page.mouse.move(box.x + box.width / 2 + 120, box.y + box.height / 2 + 60, { steps: 10 });
        await page.mouse.up();
        await page.waitForTimeout(800);
        expect(page.url()).not.toMatch(/[?&](lat|lng|z)=/);
    });

    // The favourites were opened from Brno's map; going back to it must not bring Brno back.
    test('keeps a picked city when going back to a page of the previous one', async ({ browser }) => {
        const page = await open(browser, '/brno', { located: false });
        await page.getByTestId('map-favorites-btn').click({ timeout: 30000 });
        await expect(page).toHaveURL(/\/brno\/favorites$/);
        await page.getByTestId('map-city-switcher-btn').click();
        await page.getByRole('dialog').getByRole('button', { name: /Zl[ií]n/ }).click();
        await expect(page).toHaveURL(/\/idzk$/);

        await page.goBack();
        await expect(page).toHaveURL(/\/idzk$/);
        await page.waitForTimeout(3000);
        const camera = await page.evaluate(() => JSON.parse(localStorage.getItem('departs-last-view')!).state.savedCamera);
        expect(camera.lng).toBeCloseTo(17.67, 1);
    });
});
