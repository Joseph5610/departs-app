import { test, expect } from '../fixtures/test';
import { hlavniNadrazi, mockStops, singlePlatformStations, STOPS_FILE_URL } from '../fixtures/stops';
import { MapPage } from '../page-objects/MapPage';

test.describe('Favorites Tests', () => {
    test('should add a stop to favorites, view it in the favorites panel and open a departure\'s trip', async ({ page }) => {
        const mapPage = new MapPage(page);

        // Mock stops
        await mockStops(page, hlavniNadrazi());

        // Mock departures for the stop board and the favorites panel, so the test needs no live feed
        await page.route('**/api/*/departures*', async route => {
            await route.fulfill({
                status: 200,
                contentType: 'application/json',
                body: JSON.stringify({
                    departures: [
                        {
                            tripId: 'trip-1',
                            vehicleId: 'veh-1',
                            // The API answers each departure under the stop value it was asked for.
                            stopId: new URL(route.request().url()).searchParams.get('stopId'),
                            line: 'C',
                            headsign: 'Letňany',
                            type: '1',
                            scheduled: new Date(Date.now() + 60000).toISOString(),
                            timestamp: new Date(Date.now() + 60000).toISOString(),
                            delay: 0,
                            route_color: 'C0115E'
                        }
                    ]
                })
            });
        });

        const stopsResponsePromise = page.waitForResponse(
            response => STOPS_FILE_URL.test(response.url()) && response.status() === 200,
            { timeout: 30000 }
        );

        // Navigate to map and wait for load
        await mapPage.goto();
        await stopsResponsePromise;
        await expect(mapPage.mapControls).toBeVisible({ timeout: 15000 });

        // Go directly to the stop by URL parameter to skip search
        await page.goto('/prague/stop/U1111Z1P');
        
        await expect(mapPage.detailPanel).toBeVisible();

        // Ensure we are viewing the departure board
        await expect(page.getByText('Hlavní nádraží').first()).toBeVisible();

        // Click the favorites toggle button to add this stop
        const favoriteBtn = page.getByTestId('favorite-btn');
        await expect(favoriteBtn).toBeVisible();
        await favoriteBtn.click();

        // Close the stop detail panel
        await mapPage.closeDetailPanel();
        await expect(mapPage.detailPanel).not.toBeVisible({ timeout: 10000 });

        await page.route('**/api/*/vehicle-detail*', async route => {
            await route.fulfill({
                status: 200,
                contentType: 'application/json',
                body: JSON.stringify({
                    trip_id: 'trip-1',
                    vehicle_id: 'veh-1',
                    route_short_name: 'C',
                    trip_headsign: 'Letňany',
                    type: '1',
                    route_color: 'C0115E',
                    stop_times: { features: [] }
                })
            });
        });

        // Open the favorites panel explicitly via the star button in MapControls
        await page.getByTestId('map-favorites-btn').click();

        // Favorites panel renders inside the same DetailPanel — same testid appears
        await expect(mapPage.detailPanel).toBeVisible({ timeout: 10000 });

        // The newly favorited stop should appear in the favorites list
        await expect(page.getByText('Hlavní nádraží').first()).toBeVisible();

        // A departure row opens its own trip
        await page.getByTestId('favorite-departure-trip-1').click();
        await expect(page).toHaveURL(/\/prague\/trip\/trip-1\/veh-1$/);
        await expect(page.getByTestId('vehicle-headsign')).toHaveText('Letňany', { timeout: 10000 });
    });

    test('should pin a line direction from the right-click menu and undo it from the toast', async ({ page }) => {
        await mockStops(page, hlavniNadrazi());
        await page.route('**/api/*/departures*', route => route.fulfill({
            status: 200,
            contentType: 'application/json',
            body: JSON.stringify({
                departures: [{
                    tripId: 'trip-1', stopId: 'U1111Z1P', line: 'C', headsign: 'Letňany', type: 'metro', directionId: '0',
                    scheduled: new Date(Date.now() + 60000).toISOString(), timestamp: new Date(Date.now() + 60000).toISOString(), delay: 0, route_color: 'C0115E',
                }],
            }),
        }));
        await page.goto('/prague/stop/U1111Z1P');

        const row = page.getByTestId('departure-item-trip-1');
        await row.click({ button: 'right' });
        const pinItem = page.getByRole('menuitem', { name: 'Pin line C' });
        await expect(pinItem).toBeVisible();
        expect(await page.evaluate(() => JSON.parse(localStorage.getItem('departs-preferences') ?? '{}').state?.favoriteLines ?? [])).toEqual([]);
        await pinItem.click();
        await expect(page.getByText('Line C towards Letňany added to favorites')).toBeVisible();
        await expect(page).toHaveURL(/\/prague\/stop\/U1111Z1P$/);
        const pinned = await page.evaluate(() => JSON.parse(localStorage.getItem('departs-preferences') ?? '{}').state?.favoriteLines);
        expect(pinned).toEqual([{ city: 'prague', stopId: 'U1111Z1P', line: 'C', headsign: 'Letňany' }]);

        await page.getByRole('button', { name: 'Undo' }).click();
        const afterUndo = await page.evaluate(() => JSON.parse(localStorage.getItem('departs-preferences') ?? '{}').state?.favoriteLines);
        expect(afterUndo).toEqual([]);
    });

    // A row's sideways swipe must not drag the sheet, even when the finger drifts a little vertically.
    test('should pin a line direction with a swipe without moving the mobile sheet', async ({ browser }) => {
        const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
        const page = await context.newPage();
        await page.addInitScript(() => {
            window.localStorage.setItem('departs-preferences', JSON.stringify({
                state: { hasSeenWelcome: true, selectedCity: 'prague' },
                version: 0
            }));
        });
        await mockStops(page, hlavniNadrazi());
        await page.route('**/api/*/departures*', route => route.fulfill({
            status: 200,
            contentType: 'application/json',
            body: JSON.stringify({
                departures: [{
                    tripId: 'trip-1', stopId: 'U1111Z1P', line: 'C', headsign: 'Letňany', type: 'metro', directionId: '0',
                    scheduled: new Date(Date.now() + 60000).toISOString(), timestamp: new Date(Date.now() + 60000).toISOString(), delay: 0, route_color: 'C0115E',
                }],
            }),
        }));
        await page.goto('/prague/stop/U1111Z1P');

        const row = page.getByTestId('departure-item-trip-1');
        await expect(row).toBeVisible({ timeout: 30000 });
        const sheet = page.getByTestId('detail-panel');
        const sheetTop = async () => Math.round((await sheet.boundingBox())!.y);
        await expect.poll(sheetTop).toBeGreaterThan(0);
        const before = await sheetTop();

        const box = (await row.boundingBox())!;
        const x = box.x + box.width * 0.8;
        const y = box.y + box.height / 2;
        const cdp = await context.newCDPSession(page);
        // Sent at once: a slow machine would otherwise rest the finger long enough to open the menu.
        await Promise.all([
            cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] }),
            ...Array.from({ length: 12 }, (_, i) => cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x - (i + 1) * 10, y: y + (i + 1) * 2 }] })),
        ]);
        expect(await sheetTop()).toBe(before);
        const block = page.getByText('Pin', { exact: true });
        await expect(block).toBeVisible();
        const swipeBlock = block.locator('..');
        await expect(swipeBlock).toHaveCSS('width', '88px');
        await expect(swipeBlock).toHaveCSS('border-top-left-radius', '22px');
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });

        await expect(page.getByText('Line C towards Letňany added to favorites')).toBeVisible();
        expect(await sheetTop()).toBe(before);

        await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
        for (let i = 1; i <= 12; i++) {
            await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x + i, y: y - i * 15 }] });
        }
        expect(await sheetTop()).toBeLessThan(before);
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
        await context.close();
    });

    test('should split pinned lines and stops into tabs and remember the chosen tab', async ({ page }) => {
        await page.addInitScript(() => {
            if (window.localStorage.getItem('departs-preferences')) return;
            window.localStorage.setItem('departs-preferences', JSON.stringify({
                state: {
                    hasSeenWelcome: true,
                    selectedCity: 'prague',
                    favoriteStops: [{ city: 'prague', stopId: 'U1111Z1P' }],
                    favoriteLines: [{ city: 'prague', stopId: 'U1111Z1P', line: 'C', headsign: 'Letňany' }]
                },
                version: 0
            }));
        });

        await mockStops(page, hlavniNadrazi({}));
        await page.route('**/api/*/departures*', async route => {
            await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ departures: [] }) });
        });

        await page.goto('/prague/favorites');

        const linesTab = page.getByTestId('favorites-tab-lines');
        const stopsTab = page.getByTestId('favorites-tab-stops');
        await expect(linesTab).toHaveAttribute('aria-selected', 'true');
        await expect(page.getByText('Letňany')).toBeVisible();
        // Pinned lines sit under their stop's header too.
        await expect(page.getByText('Hlavní nádraží', { exact: true })).toBeVisible();

        await stopsTab.click();
        await expect(page.getByText('Hlavní nádraží', { exact: true })).toBeVisible();
        await expect(page.getByText('Letňany')).not.toBeVisible();

        await page.reload();
        await expect(page.getByTestId('favorites-tab-stops')).toHaveAttribute('aria-selected', 'true');
    });

    // Both tabs always show, each with its own empty state; the panel opens on the tab that has pins.
    test('should show both tabs with their own empty states, opening on the one with pins', async ({ page }) => {
        await page.addInitScript(() => {
            if (window.localStorage.getItem('departs-preferences')) return;
            window.localStorage.setItem('departs-preferences', JSON.stringify({
                state: { hasSeenWelcome: true, selectedCity: 'prague', favoritesTab: 'lines', favoriteStops: [{ city: 'prague', stopId: 'U1111Z1P' }] },
                version: 0
            }));
        });
        await mockStops(page, hlavniNadrazi());
        await page.route('**/api/*/departures*', route => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ departures: [] }) }));

        await page.goto('/prague/favorites');
        await expect(page.getByTestId('favorites-tab-stops')).toHaveAttribute('aria-selected', 'true', { timeout: 30000 });
        await expect(page.getByText('Hlavní nádraží', { exact: true })).toBeVisible();

        await page.getByTestId('favorites-tab-lines').click();
        await expect(page.getByText('No pinned lines')).toBeVisible();
        await expect(page.getByTestId('favorites-reorder-toggle')).toHaveCount(0);

        await page.getByTestId('favorites-tab-stops').click();
        await page.getByTestId('favorites-reorder-toggle').click();
        await page.getByTestId('favorite-remove').click();
        await expect(page.getByText('No favorite stops')).toBeVisible();
        await expect(page.getByTestId('favorites-tab-lines')).toBeVisible();
    });

    test('should reorder pinned stops by dragging their handle', async ({ page }) => {
        await page.addInitScript(() => {
            if (window.localStorage.getItem('departs-preferences')) return;
            window.localStorage.setItem('departs-preferences', JSON.stringify({
                state: { hasSeenWelcome: true, selectedCity: 'prague', favoriteStops: ['S1', 'S2', 'S3'].map(stopId => ({ city: 'prague', stopId })) },
                version: 0
            }));
        });

        const stop = (id: string, name: string) => ({ id, name, pos: [14.4332, 50.0831] as [number, number] });
        await mockStops(page, singlePlatformStations([stop('S1', 'Alfa'), stop('S2', 'Beta'), stop('S3', 'Gama')]));
        await page.route('**/api/*/departures*', async route => {
            await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ departures: [] }) });
        });

        await page.goto('/prague/favorites');

        // Handles appear only in reorder mode.
        await page.getByTestId('favorites-reorder-toggle').click();
        const handles = page.getByTestId('drag-handle');
        await expect(handles).toHaveCount(3);
        const from = (await handles.nth(2).boundingBox())!;
        const to = (await handles.nth(0).boundingBox())!;
        await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
        await page.mouse.down();
        await page.mouse.move(from.x + from.width / 2, to.y - 10, { steps: 25 });
        await page.mouse.up();

        const reorderTitles = page.getByTestId('favorite-reorder-title');
        await expect(reorderTitles).toHaveText(['Gama', 'Alfa', 'Beta']);

        await page.reload();
        const titles = page.getByTestId('detail-panel').getByRole('button', { name: /^(Alfa|Beta|Gama)$/ });
        await expect(titles).toHaveText(['Gama', 'Alfa', 'Beta']);

        // The handle also moves its row with the arrow keys, keeping focus for the next press.
        await page.getByTestId('favorites-reorder-toggle').click();
        await handles.nth(2).focus();
        await page.keyboard.press('ArrowUp');
        await expect(reorderTitles).toHaveText(['Gama', 'Beta', 'Alfa']);
        await page.keyboard.press('ArrowUp');
        await expect(reorderTitles).toHaveText(['Beta', 'Gama', 'Alfa']);
    });

    // Unpinning lives in edit mode only; the plain list carries no stars.
    test('should unpin a stop only in edit mode, leaving edit mode once nothing is left', async ({ page }) => {
        await page.addInitScript(() => {
            if (window.localStorage.getItem('departs-preferences')) return;
            window.localStorage.setItem('departs-preferences', JSON.stringify({
                state: { hasSeenWelcome: true, selectedCity: 'prague', favoriteStops: [{ city: 'prague', stopId: 'S1' }] },
                version: 0
            }));
        });
        await mockStops(page, singlePlatformStations([{ id: 'S1', name: 'Alfa', pos: [14.4332, 50.0831] }]));
        await page.route('**/api/*/departures*', route => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ departures: [] }) }));

        await page.goto('/prague/favorites');
        const panel = page.getByTestId('detail-panel');
        await expect(panel.getByRole('button', { name: 'Alfa' })).toBeVisible({ timeout: 30000 });
        await expect(panel.getByRole('button', { name: /^Remove/ })).toHaveCount(0);

        await page.getByTestId('favorites-reorder-toggle').click();
        await panel.getByRole('button', { name: 'Remove stop Alfa from favorites' }).click();
        await expect(page.getByTestId('favorite-reorder-title')).toHaveCount(0);
        await expect(page.getByTestId('favorites-reorder-toggle')).toHaveCount(0);
        expect(await page.evaluate(() => JSON.parse(localStorage.getItem('departs-preferences') ?? '{}').state?.favoriteStops)).toEqual([]);

        await page.getByRole('button', { name: 'Undo' }).click();
        await expect(panel.getByRole('button', { name: 'Alfa' })).toBeVisible();
    });

    // Edit mode groups lines by stop as the list does: a stop's handle moves its lines together, a line's only within its stop.
    test('should reorder pinned lines by stop group and within their stop', async ({ page }) => {
        const pinned = [['S1', '1'], ['S2', '2'], ['S1', '3']].map(([stopId, line]) => ({ city: 'prague', stopId, line, headsign: `To ${line}` }));
        await page.addInitScript((lines) => {
            if (window.localStorage.getItem('departs-preferences')) return;
            window.localStorage.setItem('departs-preferences', JSON.stringify({ state: { hasSeenWelcome: true, selectedCity: 'prague', favoriteLines: lines }, version: 0 }));
        }, pinned);
        const stop = (id: string, name: string) => ({ id, name, pos: [14.4332, 50.0831] as [number, number] });
        await mockStops(page, singlePlatformStations([stop('S1', 'Alfa'), stop('S2', 'Beta')]));
        await page.route('**/api/*/departures*', route => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ departures: [] }) }));
        const stored = () => page.evaluate(() => JSON.parse(localStorage.getItem('departs-preferences') ?? '{}').state?.favoriteLines?.map((f: { line: string }) => f.line));

        await page.goto('/prague/favorites');
        await page.getByTestId('favorites-reorder-toggle').click();
        const titles = page.getByTestId('favorite-reorder-title');
        await expect(titles).toHaveText(['To 1', 'To 3', 'To 2'], { timeout: 30000 });

        // Handles in order: stop Alfa, its lines 1 and 3, stop Beta (whose one line has none).
        const handles = page.getByTestId('drag-handle');
        await expect(handles).toHaveCount(4);
        await handles.nth(3).focus();
        await page.keyboard.press('ArrowUp');
        await expect(titles).toHaveText(['To 2', 'To 1', 'To 3']);
        expect(await stored()).toEqual(['2', '1', '3']);

        await handles.nth(3).focus();
        await page.keyboard.press('ArrowUp');
        await expect(titles).toHaveText(['To 2', 'To 3', 'To 1']);
        expect(await stored()).toEqual(['2', '3', '1']);
    });

    test('should unpin a line in edit mode and undo it back to its place', async ({ page }) => {
        const pinned = ['C', 'A', 'B'].map(line => ({ city: 'prague', stopId: 'U1111Z1P', line, headsign: `To ${line}` }));
        await page.addInitScript((lines) => {
            if (window.localStorage.getItem('departs-preferences')) return;
            window.localStorage.setItem('departs-preferences', JSON.stringify({ state: { hasSeenWelcome: true, selectedCity: 'prague', favoriteLines: lines }, version: 0 }));
        }, pinned);
        await mockStops(page, hlavniNadrazi());
        await page.route('**/api/*/departures*', route => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ departures: [] }) }));
        const stored = () => page.evaluate(() => JSON.parse(localStorage.getItem('departs-preferences') ?? '{}').state?.favoriteLines?.map((f: { line: string }) => f.line));

        await page.goto('/prague/favorites');
        await page.getByTestId('favorites-reorder-toggle').click();
        await expect(page.getByTestId('favorite-reorder-title')).toHaveText(['To C', 'To A', 'To B'], { timeout: 30000 });
        await page.getByRole('button', { name: 'Remove line A towards To A from favorites' }).click();
        await expect(page.getByTestId('favorite-reorder-title')).toHaveText(['To C', 'To B']);
        expect(await stored()).toEqual(['C', 'B']);

        await page.getByRole('button', { name: 'Undo' }).click();
        await expect(page.getByTestId('favorite-reorder-title')).toHaveText(['To C', 'To A', 'To B']);
        expect(await stored()).toEqual(['C', 'A', 'B']);
    });

    // The sheet's swipe must not take over a reorder drag started on the handle.
    test('should not move the mobile sheet while dragging a favourite by its handle', async ({ browser }) => {
        const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
        const page = await context.newPage();
        await page.addInitScript(() => {
            window.localStorage.setItem('departs-preferences', JSON.stringify({
                state: { hasSeenWelcome: true, selectedCity: 'prague', favoriteStops: ['S1', 'S2'].map(stopId => ({ city: 'prague', stopId })) },
                version: 0
            }));
        });

        const stop = (id: string, name: string) => ({ id, name, pos: [14.4332, 50.0831] as [number, number] });
        await mockStops(page, singlePlatformStations([stop('S1', 'Alfa'), stop('S2', 'Beta')]));
        await page.route('**/api/*/departures*', async route => {
            await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ departures: [] }) });
        });

        await page.goto('/prague/favorites');
        await page.getByTestId('favorites-reorder-toggle').tap();
        const handle = page.getByTestId('drag-handle').first();
        await expect(handle).toBeVisible({ timeout: 30000 });
        const sheet = page.getByTestId('detail-panel');
        const sheetTop = async () => Math.round((await sheet.boundingBox())!.y);
        await expect.poll(sheetTop).toBeGreaterThan(0);
        const before = await sheetTop();

        const box = (await handle.boundingBox())!;
        const x = box.x + box.width / 2;
        const y = box.y + box.height / 2;
        const cdp = await context.newCDPSession(page);
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
        for (let i = 1; i <= 15; i++) {
            await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: y + i * 12 }] });
        }
        expect(await sheetTop()).toBe(before);
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });

        await expect(page.getByTestId('favorite-reorder-title')).toHaveText(['Beta', 'Alfa']);
        expect(await sheetTop()).toBe(before);
        await context.close();
    });
});
