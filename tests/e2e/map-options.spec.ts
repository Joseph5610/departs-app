import { test, expect, type Page } from '../fixtures/test';
import { mockStops } from '../fixtures/stops';
import { MapPage } from '../page-objects/MapPage';
import { MapOptionsPage } from '../page-objects/MapOptionsPage';
import { SettingsPage } from '../page-objects/SettingsPage';

const open = async (page: Page, path: string, preferences: Record<string, unknown> = {}) => {
    const city = path.split(/[/?]/)[1];
    await page.addInitScript(state => {
        window.localStorage.setItem('departs-preferences', JSON.stringify({ state: { hasSeenWelcome: true, ...state }, version: 0 }));
    }, { selectedCity: city, ...preferences });
    await page.goto(path);
    const mapPage = new MapPage(page);
    await expect(mapPage.mapControls).toBeVisible({ timeout: 15000 });
    return mapPage;
};

test.describe('Map options', () => {
    test('switch what the map shows, apart from the app\'s settings', async ({ page }) => {
        const mapPage = await open(page, '/prague', { showStops: true });
        await mapPage.openMapOptions();
        const options = new MapOptionsPage(page);
        const bus = options.container.getByTestId('vehicle-type-bus');

        await expect(options.vehiclesTile).toHaveAttribute('aria-pressed', 'true');
        await expect(bus).toBeVisible();
        await options.vehiclesTile.click();
        await expect(options.vehiclesTile).toHaveAttribute('aria-pressed', 'false');
        await expect(bus).toHaveCount(0);

        await options.stopsTile.click();
        await expect(options.stopsTile).toHaveAttribute('aria-pressed', 'false');
        await expect(options.stopNamesTile).toBeDisabled();
        await options.closeButton.click();
        await expect(options.container).toHaveCount(0);

        await mapPage.openSettings();
        const settings = new SettingsPage(page);
        await expect(settings.container.getByTestId('theme-light')).toBeVisible();
        await expect(settings.container.getByTestId('layer-vehicles')).toHaveCount(0);
    });

    test('close on their own Escape and stay open while the map moves', async ({ page }) => {
        const mapPage = await open(page, '/prague/stats');
        await expect(mapPage.detailPanel).toBeVisible();
        await mapPage.openMapOptions();
        const options = new MapOptionsPage(page);
        await expect(options.container).toBeVisible();
        // As after a click on the map: the sidebar hears the key too.
        await page.evaluate(() => (document.activeElement as HTMLElement).blur());
        await page.keyboard.press('Escape');
        await expect(options.container).toHaveCount(0);
        await expect(mapPage.detailPanel).toBeVisible();

        await mapPage.openMapOptions();
        await page.getByTestId('detail-panel-close').focus();
        await page.keyboard.press('Escape');
        await expect(mapPage.detailPanel).toHaveCount(0);
        await expect(options.container).toBeVisible();

        await page.mouse.move(600, 600);
        await page.mouse.down();
        await page.mouse.move(650, 620, { steps: 4 });
        await page.mouse.up();
        await expect(options.container).toBeVisible();
    });

    test('never sit under the search, which moves aside for them', async ({ page }) => {
        const mapPage = await open(page, '/prague');
        await mapPage.openMapOptions();
        const options = new MapOptionsPage(page);
        const search = page.getByRole('combobox').first();
        for (const width of [1440, 1280, 1024]) {
            await page.setViewportSize({ width, height: 720 });
            await expect.poll(async () => {
                const [panel, field] = await Promise.all([options.container.boundingBox(), search.boundingBox()]);
                return panel!.x - (field!.x + field!.width);
            }).toBeGreaterThan(0);
        }
    });

    test('cover the search where a narrow window has no room for both', async ({ page }) => {
        await page.setViewportSize({ width: 960, height: 720 });
        const mapPage = await open(page, '/prague/stats');
        await expect(mapPage.detailPanel).toBeVisible();
        await mapPage.openMapOptions();
        const title = new MapOptionsPage(page).container.getByRole('heading').first();
        await expect.poll(() => title.evaluate(el => {
            const { left, top, height } = el.getBoundingClientRect();
            return el.contains(document.elementFromPoint(left + 4, top + height / 2));
        })).toBe(true);
    });

    test('scroll to their last filter in a short window', async ({ page }) => {
        await page.setViewportSize({ width: 1280, height: 560 });
        const mapPage = await open(page, '/prague', { showStops: true });
        await mapPage.openMapOptions();
        const options = new MapOptionsPage(page);
        const last = options.container.getByTestId('stop-type-funicular');
        await expect(last).not.toBeInViewport();
        await options.stopsTile.hover();
        // A little sideways too, as a trackpad does: the panel scrolls down only.
        await page.mouse.wheel(300, 2000);
        await expect(last).toBeInViewport({ ratio: 1 });
    });

    test('are never covered by the sidebar, however wide it is', async ({ page }) => {
        const mapPage = await open(page, '/prague/stats', { sidebarWidthPx: 880 });
        await expect(mapPage.detailPanel).toBeVisible();
        await mapPage.openMapOptions();
        const options = new MapOptionsPage(page);
        const gap = async () => {
            const [panel, sidebar] = await Promise.all([options.container.boundingBox(), mapPage.detailPanel.boundingBox()]);
            return panel!.x - (sidebar!.x + sidebar!.width);
        };
        await page.setViewportSize({ width: 1024, height: 720 });
        await expect.poll(gap).toBeGreaterThan(0);

        // No room for both: the map options lie over the sidebar's edge.
        await page.setViewportSize({ width: 780, height: 720 });
        await expect.poll(gap).toBeLessThan(0);
        await expect.poll(() => options.vehiclesTile.evaluate(el => {
            const { left, top, height } = el.getBoundingClientRect();
            return el.contains(document.elementFromPoint(left + 4, top + height / 2));
        })).toBe(true);
    });

    test('go back to their defaults at once, offered only while something differs', async ({ page }) => {
        const mapPage = await open(page, '/prague');
        await mapPage.openMapOptions();
        const options = new MapOptionsPage(page);
        const pointsOfSale = options.container.getByTestId('layer-points-of-sale');
        const tram = options.container.getByTestId('vehicle-type-tram');
        await expect(tram).toBeVisible();
        await expect(options.resetButton).toHaveCount(0);

        // A layer alone is a change too, one switched on as well as off.
        await pointsOfSale.click();
        await expect(options.resetButton).toBeVisible();
        await tram.click();
        await options.stopsTile.click();
        await options.resetButton.click();
        await expect(pointsOfSale).toHaveAttribute('aria-pressed', 'false');
        await expect(tram).toHaveAttribute('aria-pressed', 'false');
        await expect(options.stopsTile).toHaveAttribute('aria-pressed', 'true');
        await expect(options.resetButton).toHaveCount(0);
    });

    test('offer the same layers and types in every region', async ({ page }) => {
        const mapPage = await open(page, '/prague', { showStops: true });
        const options = new MapOptionsPage(page);
        const offered = () => options.container.locator('[data-testid^="layer-"], [data-testid*="-type-"]').evaluateAll(all => all.map(el => el.getAttribute('data-testid')));
        await mapPage.openMapOptions();
        await expect(options.container.getByTestId('stop-type-tram')).toBeVisible();
        const inPrague = await offered();
        expect(inPrague).toHaveLength(23);

        await page.goto('/presov');
        await mapPage.openMapOptions();
        await expect(options.container.getByTestId('stop-type-tram')).toBeVisible();
        expect(await offered()).toEqual(inPrague);
    });

    test('mark the button while a filter is set', async ({ page }) => {
        const mapPage = await open(page, '/presov', { stopTypeFilter: ['metro'], showStops: true });
        const button = page.getByTestId('map-options-btn');
        await expect(button.locator('svg.lucide-funnel, svg.lucide-filter')).toBeVisible();
        await mapPage.openMapOptions();
        await new MapOptionsPage(page).container.getByTestId('stop-type-metro').click();
        await expect(button.locator('svg')).toHaveCount(1);
    });

    test('are a card in the phone\'s sheet that closes back to the map', async ({ page }) => {
        await page.setViewportSize({ width: 390, height: 844 });
        const mapPage = await open(page, '/prague');
        await mapPage.openMapOptions();
        const sheet = page.getByTestId('detail-panel');
        await expect(sheet.getByTestId('layer-vehicles')).toBeVisible();
        await expect(page.getByTestId('map-options-content')).toHaveCount(0);
        await sheet.getByRole('button', { name: 'Close' }).first().click();
        await expect(sheet.getByTestId('layer-vehicles')).toHaveCount(0);
    });

    test('take the place of the card open in the phone\'s sheet, and give it up to the next one', async ({ page }) => {
        await page.setViewportSize({ width: 390, height: 844 });
        const mapPage = await open(page, '/prague');
        const sheet = page.getByTestId('detail-panel');
        const layers = sheet.getByTestId('layer-vehicles');
        await mapPage.openSettings();
        await expect(sheet.getByTestId('theme-light')).toBeVisible();
        // The map's buttons hide behind a full sheet and are back over a half one.
        await sheet.getByRole('button', { name: 'Expand or collapse the panel' }).click();
        await mapPage.openMapOptions();
        await expect(layers).toBeVisible();

        await mapPage.openSettings();
        await expect(sheet.getByTestId('theme-light')).toBeVisible();
        await sheet.getByRole('button', { name: 'Close' }).first().click();
        await expect(sheet.getByTestId('theme-light')).toHaveCount(0);
        await expect(layers).toHaveCount(0);
    });

    test('make way on a phone for the stop tapped on the map, also when it is open already', async ({ page }) => {
        const BRNO: [number, number] = [16.6068, 49.1951];
        // Up the map, as the card covers its middle.
        const pos: [number, number] = [BRNO[0], BRNO[1] + 0.0045];
        await page.setViewportSize({ width: 390, height: 844 });
        await page.addInitScript(([lng, lat]) => {
            window.localStorage.setItem('departs-last-view', JSON.stringify({ state: { savedCamera: { lat, lng, zoom: 14 }, savedCameraAt: Date.now() }, version: 1 }));
        }, BRNO);
        await mockStops(page, {
            stations: [{ id: 'U1', name: 'Grohova', pos }],
            platforms: [{ id: 'U1Z1', station: 'U1', pos, routes: ['1'] }],
            routes: { 1: { name: '1', type: 'tram', route_color: 'C0115E' } },
        });
        await page.route('**/api/*/vehicles*', route => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ type: 'FeatureCollection', features: [], status: 'ok' }) }));
        await page.route('**/api/*/departures*', route => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ departures: [] }) }));
        const mapPage = await open(page, '/brno');
        const layers = page.getByTestId('detail-panel').getByTestId('layer-vehicles');
        const canvas = page.locator('.maplibregl-canvas');
        /** Taps the one stop, found by the pointer over it, as the map is a canvas. */
        const tapStop = async () => {
            await mapPage.openMapOptions();
            await expect(layers).toBeVisible();
            await expect(async () => {
                for (let y = 90; y < 370; y += 10) {
                    await page.mouse.move(195, y);
                    await page.waitForTimeout(30);
                    if (await canvas.evaluate(el => getComputedStyle(el).cursor === 'pointer')) return page.mouse.click(195, y);
                }
                throw new Error('no stop under the pointer');
            }).toPass({ timeout: 20000 });
        };
        await tapStop();
        await expect(page).toHaveURL(/\/brno\/stop\/U1/);
        await expect(layers).toHaveCount(0);

        await tapStop();
        await expect(layers).toHaveCount(0);
    });
});
