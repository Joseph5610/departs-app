import { test, expect, type Page } from '../fixtures/test';
import { hlavniNadrazi, mockStops } from '../fixtures/stops';
import { E2E_BUILD } from '../fixtures/staticData';

const MIN = 60_000;

/** A timetable time (`HH:MM:SS`) `offsetMs` from now in Prague, as the trip detail gives it. */
const pragueTime = (offsetMs: number) =>
    new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Prague', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' })
        .format(Date.now() + offsetMs);

const stop = (sequence: number, id: string, name: string, offsetMs: number) => ({
    type: 'Feature',
    geometry: { type: 'Point', coordinates: [14.4332 + sequence / 1000, 50.0831] },
    properties: { stop_id: id, stop_name: name, stop_sequence: sequence, arrival_time: pragueTime(offsetMs), departure_time: pragueTime(offsetMs) },
});

/** A trip leaving Hlavní nádraží in `leavesInMin` with two stops after it; `running`: its vehicle has left the first stop. */
async function mockTrip(page: Page, { running = false, extraStops = 0, leavesInMin = 20 } = {}) {
    await mockStops(page, hlavniNadrazi());
    await page.route('**/api/*/departures*', route => route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
            departures: [{
                tripId: 'trip-1', vehicleId: 'veh-1', line: 'C', headsign: 'Letňany', type: 'metro', stopId: 'U1111Z1P',
                scheduled: new Date(Date.now() + leavesInMin * MIN).toISOString(), timestamp: new Date(Date.now() + leavesInMin * MIN).toISOString(),
                delay: 0, isCanceled: false, directionId: '0',
            }],
        }),
    }));
    await page.route('**/api/*/vehicle-detail*', route => route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
            gtfs_trip_id: new URL(route.request().url()).searchParams.get('tripId') ?? 'trip-1', vehicle_id: 'veh-1', route_short_name: 'C', trip_headsign: 'Letňany', route_type: 'metro',
            route_color: 'C0115E', delay: 0, is_static_fallback: !running, state_position: running ? 'on_track' : 'unknown', last_stop_sequence: running ? 1 : null,
            stop_times: { features: [stop(1, 'U1111Z1P', 'Hlavní nádraží', leavesInMin * MIN), stop(2, 'U2222', 'Florenc', 25 * MIN), stop(3, 'U3333', 'Vysočanská', 30 * MIN),
                ...Array.from({ length: extraStops }, (_, i) => stop(4 + i, `U9${i}`, `Stop ${i + 1}`, (32 + 2 * i) * MIN))] },
        }),
    }));
}

/** A running `trip-1` departing Florenc on the board, and a live vehicle 9187 on `vehicleTripId` to find in search. */
async function mockBoardAndVehicle(page: Page, vehicleTripId: string) {
    await mockTrip(page, { running: true });
    await page.route('**/api/*/vehicles*', route => route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ type: 'FeatureCollection', features: [{
            type: 'Feature',
            geometry: { type: 'Point', coordinates: [14.4332, 50.0831] },
            properties: { vehicle_id: '9187', gtfs_trip_id: vehicleTripId, route_short_name: 'C', route_type: 'metro', route_color: '#C0115E', delay: 0, state_position: 'on_track', bearing: 0, last_updated: new Date().toISOString() },
        }] }),
    }));
    await page.route('**/api/*/departures*', route => route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ departures: [{
            tripId: 'trip-1', vehicleId: 'veh-1', line: 'C', headsign: 'Letňany', type: 'metro', stopId: 'U2222',
            scheduled: new Date(Date.now() + 25 * MIN).toISOString(), timestamp: new Date(Date.now() + 25 * MIN).toISOString(),
            delay: 0, isCanceled: false, directionId: '0',
        }] }),
    }));
}

/** A saved trip on `tripId`, boarding at Hlavní nádraží in 20 min and getting off at Florenc, as the app stores it. */
const savedTrip = (tripId: string, city = 'prague') => ({
    city, tripId, vehicleId: 'veh-1', exitSequence: 2, exitStopName: 'Florenc', toEnd: false, startedAt: Date.now(), revision: 1,
    board: { sequence: 1, stopId: 'U1111Z1P', stopName: 'Hlavní nádraží', scheduledMs: Date.now() + 20 * MIN, leadMin: 5 },
});

/** Stores trips before the app loads, as if saved in an earlier visit. */
const seedTrips = (page: Page, trips: object[]) => page.addInitScript((stored) => {
    localStorage.setItem('departs-ride', JSON.stringify({ state: { trips: stored, followed: null, unfollowedKey: null }, version: 4 }));
}, trips);

const storedTrips = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem('departs-ride') ?? '{}').state?.trips ?? []);

test.describe('My trip', () => {
    test('takes a trip from a board: boarding stop preset, exit picked, bar shown, trip ended from its card', async ({ page }) => {
        await mockTrip(page);
        await page.goto('/prague/stop/U1111Z1P');

        await page.locator('[data-testid^="departure-item-"]').first().click({ button: 'right' });
        await page.getByRole('menuitem', { name: /Take this trip|Jedu tímto|Idem týmto/ }).click();
        const sheet = page.getByRole('dialog').filter({ has: page.getByTestId('my-trip-save') });
        await expect(sheet).toBeVisible();
        // The board's stop is the boarding stop, counted down to, with a lead preselected.
        await expect(sheet.getByRole('button', { name: /^(Get on|Nástup)/ })).toContainText(/(in|za|o) (19|20) min/);
        await expect(sheet.getByText('Hlavní nádraží', { exact: false }).first()).toBeVisible();
        await sheet.getByRole('button', { name: /Get on|Nástup/ }).click();
        await expect(sheet.locator('[role=group] button[aria-pressed=true]')).toHaveCount(1);

        await sheet.getByRole('button', { name: /Get off|Výstup/ }).click();
        await sheet.getByRole('button', { name: /Florenc/ }).click();
        await sheet.getByTestId('my-trip-save').click();
        await expect(sheet).toBeHidden();

        const bar = page.getByTestId('boarding-bar');
        await expect(bar).toContainText('Hlavní nádraží');
        const trips = await page.evaluate(() => JSON.parse(localStorage.getItem('departs-ride') ?? '{}').state?.trips);
        expect(trips).toHaveLength(1);
        expect(trips[0]).toMatchObject({ tripId: 'trip-1', exitStopName: 'Florenc', toEnd: false, board: { stopName: 'Hlavní nádraží' } });

        // The bar opens the trip, whose card shows both stops and ends the trip.
        await bar.getByRole('button').first().click();
        const card = page.getByTestId('my-trip-card');
        await expect(card).toContainText('Florenc');
        await card.getByRole('button', { name: /End trip|Ukončit cestu/ }).click();
        await expect(page.getByTestId('boarding-bar')).toHaveCount(0);
    });

    test('counts down to a departure over an hour away in hours and minutes', async ({ page }) => {
        await mockTrip(page);
        const trip = savedTrip('trip-1');
        await seedTrips(page, [{ ...trip, board: { ...trip.board, scheduledMs: Date.now() + 109 * MIN } }]);
        await page.goto('/prague');
        await expect(page.getByTestId('boarding-bar')).toContainText(/1\s*h\s*4[89]\s*min/);
    });

    // The menu and the long press belong to the departure pressed, not to the direction's next one.
    for (const input of ['right click', 'long press'] as const) {
        test(`takes the later departure under a ${input}, as a chip and in the open list`, async ({ browser }) => {
            const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: input === 'long press', isMobile: input === 'long press' });
            const page = await context.newPage();
            await page.addInitScript(() => localStorage.setItem('departs-preferences', JSON.stringify({ state: { hasSeenWelcome: true, selectedCity: 'prague' }, version: 0 })));
            await mockTrip(page);
            const now = Date.now();
            let gone: string | null = null;
            await page.route('**/api/*/departures*', route => route.fulfill({
                status: 200,
                contentType: 'application/json',
                body: JSON.stringify({
                    departures: [3, 13, 23, 33, 63].map((min, i) => ({
                        tripId: `trip-${i + 1}`, vehicleId: 'veh-1', line: 'C', headsign: 'Letňany', type: 'metro', stopId: 'U1111Z1P',
                        scheduled: new Date(now + min * MIN).toISOString(), timestamp: new Date(now + min * MIN).toISOString(),
                        delay: 0, isCanceled: false, directionId: '0',
                    })).filter(dep => dep.tripId !== gone),
                }),
            }));
            await page.route('**/api/*/vehicle-detail*', route => {
                requested.push(new URL(route.request().url()).searchParams.get('tripId'));
                return route.fallback();
            });
            const requested: (string | null)[] = [];
            const openMenu = async (tripId: string) => {
                const item = page.getByTestId(`departure-item-${tripId}`);
                if (input === 'right click') { await item.click({ button: 'right' }); return; }
                // Raw touches wait for nothing, so let the row settle first.
                await item.click({ trial: true });
                const box = (await item.boundingBox())!;
                const cdp = await context.newCDPSession(page);
                await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: box.x + 20, y: box.y + box.height / 2 }] });
                await expect(page.getByRole('menuitem', { name: /Take this trip/ })).toBeVisible();
                // The finger still resting on the open menu must not drag the sheet.
                const sheetTop = async () => Math.round((await page.getByTestId('detail-panel').boundingBox())!.y);
                const before = await sheetTop();
                for (const dy of [10, 20, 30]) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: box.x + 20, y: box.y + box.height / 2 + dy }] });
                expect(await sheetTop()).toBe(before);
                await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
            };
            const take = async (tripId: string, whileOpen?: () => Promise<void>) => {
                requested.length = 0;
                await openMenu(tripId);
                await whileOpen?.();
                await page.getByRole('menuitem', { name: /Take this trip/ }).click();
                await expect(page.getByTestId('my-trip-save')).toBeVisible();
                await expect.poll(() => requested).toContain(tripId);
                expect(requested).not.toContain('trip-1');
            };

            await page.goto('/prague/stop/U1111Z1P');
            // The board refreshes without the departure while its menu is open.
            await take('trip-2', async () => {
                await expect(page.getByRole('menuitem', { name: /Take this trip/ })).toBeVisible();
                gone = 'trip-2';
                await expect(page.getByTestId('departure-item-trip-2')).toHaveCount(0, { timeout: 30000 });
            });
            gone = null;

            await page.goto('/prague/stop/U1111Z1P');
            await page.getByText(/^\+\d$/).click();
            await take('trip-5');
            await context.close();
        });
    }

    // The boarding alert is optional: the boarding stop alone still starts the exit watch.
    test('saves a boarding stop without an alert', async ({ page }) => {
        await mockTrip(page);
        await page.goto('/prague/stop/U1111Z1P');
        await page.locator('[data-testid^="departure-item-"]').first().click({ button: 'right' });
        await page.getByRole('menuitem', { name: /Take this trip|Jedu tímto|Idem týmto/ }).click();
        const sheet = page.getByRole('dialog').filter({ has: page.getByTestId('my-trip-save') });
        await sheet.getByRole('button', { name: /Get on|Nástup/ }).click();
        await sheet.getByRole('button', { name: /^(Off|Vypnuto)$/ }).click();
        await expect(sheet.locator('[role=group] button[aria-pressed=true]')).toHaveText(/^(Off|Vypnuto)$/);
        await sheet.getByRole('button', { name: /Get off|Výstup/ }).click();
        await sheet.getByRole('button', { name: /Florenc/ }).click();
        await sheet.getByTestId('my-trip-save').click();
        await expect(sheet).toBeHidden();
        expect(await storedTrips(page)).toMatchObject([{ tripId: 'trip-1', exitSequence: 2, board: { sequence: 1, leadMin: null } }]);
    });

    test('shows which metro car is nearest the way out at the exit, on the trip card and in the sheet', async ({ page }) => {
        await mockTrip(page);
        await page.route(`**/prague/${E2E_BUILD}/metro_exits.json`, route => route.fulfill({
            status: 200,
            contentType: 'application/json',
            body: JSON.stringify({ U2222: { exits: [['E1 (C)', 'Křižíkova', [2, 3, 4]], ['E6', null, [5]]], stepFree: ['E2 (B)', [1, 2]] } }),
        }));
        await seedTrips(page, [savedTrip('trip-1')]);
        await page.goto('/prague/trip/trip-1/veh-1');

        const hint = page.getByTestId('my-trip-card').getByTestId('metro-exit-hint');
        await expect(hint).toContainText('E1 (C)');
        await expect(hint).toContainText('Křižíkova');
        await expect(hint.getByRole('img', { name: /cars 2–4|2\.–4\./ })).toBeVisible();
        await expect(hint).toContainText('E2 (B)');

        await page.getByTestId('my-trip-card').getByRole('button', { name: /Florenc/ }).click();
        const sheet = page.getByRole('dialog').filter({ has: page.getByTestId('my-trip-save') });
        await expect(sheet).toBeVisible();
        // The exit list is open on its section; closing it shows the hint.
        await sheet.getByRole('button', { name: /Get off|Výstup/ }).click();
        await expect(sheet.getByTestId('metro-exit-hint')).toContainText('E6');
    });

    test('follows a trip shared with its boarding stop and exit', async ({ page }) => {
        await mockTrip(page);
        await page.goto('/prague/trip/trip-1/veh-1?board=1&exit=2');

        await expect(page.getByTestId('follow-boarding-bar')).toContainText('Hlavní nádraží');
        const followed = await page.evaluate(() => JSON.parse(localStorage.getItem('departs-ride') ?? '{}').state?.followed);
        expect(followed).toMatchObject({ tripId: 'trip-1', exitSequence: 2, toEnd: false, board: { sequence: 1 } });
    });

    test('ignores a shared link naming a stop the trip does not have', async ({ page }) => {
        await mockTrip(page);
        await page.goto('/prague/trip/trip-1/veh-1?exit=99');
        await expect(page.getByTestId('vehicle-headsign')).toHaveText('Letňany');
        const followed = await page.evaluate(() => JSON.parse(localStorage.getItem('departs-ride') ?? '{}').state?.followed ?? null);
        expect(followed).toBeNull();
    });

    test('pins the line of an opened trip at its stop, and Escape steps back to the board', async ({ page }) => {
        await mockTrip(page);
        await page.goto('/prague/stop/U1111Z1P');
        await page.getByTestId('departure-item-trip-1').click();
        const pin = page.getByTestId('pin-line-btn');
        await expect(pin).toHaveAttribute('aria-pressed', 'false');
        await pin.click();
        await expect(pin).toHaveAttribute('aria-pressed', 'true');
        const pinned = await page.evaluate(() => JSON.parse(localStorage.getItem('departs-preferences') ?? '{}').state?.favoriteLines);
        expect(pinned).toMatchObject([{ city: 'prague', line: 'C', headsign: 'Letňany' }]);

        await page.keyboard.press('Escape');
        await expect(page).toHaveURL(/\/prague\/stop\/U1111Z1P/);
        await expect(page.getByTestId('departure-item-trip-1')).toBeVisible();
    });

    test('opens the My trip sheet from the departure row right-click menu', async ({ page }) => {
        await mockTrip(page);
        await page.goto('/prague/stop/U1111Z1P');
        await page.getByTestId('departure-item-trip-1').click({ button: 'right' });
        await page.getByRole('menuitem', { name: /Take this trip|Jedu tímto spojem/ }).click();
        await expect(page.getByTestId('my-trip-save')).toBeVisible();
    });

    // Showing the trip already open would only close the sheet, so the link is offered from a board alone.
    test('offers to show the trip only when it is not the one open', async ({ page }) => {
        await mockTrip(page);
        await page.goto('/prague/stop/U1111Z1P');
        await page.getByTestId('departure-item-trip-1').click({ button: 'right' });
        await page.getByRole('menuitem', { name: /Take this trip|Jedu tímto spojem/ }).click();
        const showTrip = page.getByRole('button', { name: /^(Show trip|Zobrazit spoj)$/ });
        await expect(showTrip).toBeVisible();

        await page.goto('/prague/trip/trip-1/veh-1');
        await page.getByRole('button', { name: /Take this trip|Jedu tímto spojem/ }).first().click();
        await expect(page.getByTestId('my-trip-save')).toBeVisible();
        await expect(showTrip).toHaveCount(0);
    });

    // Already aboard and riding to the end is a valid trip: tracked in the bar, with no alerts.
    test('saves a trip taken already aboard to its end', async ({ page }) => {
        await mockTrip(page, { running: true });
        await page.goto('/prague/trip/trip-1/veh-1');
        await page.getByRole('button', { name: /Take this trip|Jedu tímto spojem/ }).first().click();
        const save = page.getByTestId('my-trip-save');
        await expect(save).toBeEnabled();
        await save.click();
        await expect(save).toBeHidden();
        expect(await storedTrips(page)).toMatchObject([{ tripId: 'trip-1', board: null, toEnd: true }]);
        await expect(page.getByTestId('my-trip-card').getByRole('button', { name: /Vysočanská/ })).toContainText(/\d{1,2}:\d{2}/);
    });

    test('says only that it is too late when no reminder fits before the departure', async ({ page }) => {
        await mockTrip(page, { leavesInMin: 1 });
        await page.goto('/prague/trip/trip-1/veh-1');
        await page.getByRole('button', { name: /Take this trip|Jedu tímto spojem/ }).first().click();
        const sheet = page.getByRole('dialog').filter({ has: page.getByTestId('my-trip-save') });
        await sheet.getByRole('button', { name: /^(Get on|Nástup)/ }).click();
        await expect(sheet.getByText(/Too late for a reminder|Na připomenutí už je pozdě/)).toBeVisible();
        await expect(sheet.getByText(/Departure reminder|Připomenout odjezd/)).toHaveCount(0);
    });

    // The stop belongs to one opening of the trip: found later by its vehicle, the trip has no stop to board at.
    test('forgets the board a trip was once opened from when its vehicle is picked by itself', async ({ page }) => {
        await mockBoardAndVehicle(page, 'trip-1');
        const take = page.getByRole('button', { name: /Take this trip|Jedu tímto spojem/ }).first();
        const sheet = page.getByRole('dialog').filter({ has: page.getByTestId('my-trip-save') });
        const aboardRow = sheet.getByRole('button', { name: /^(On board|Ve voze)$/ });

        await page.goto('/prague/stop/U1111Z1P');
        await page.getByTestId('departure-item-trip-1').click();
        await take.click();
        await expect(sheet.getByRole('button', { name: /^(Get on|Nástup)/ })).toContainText('Florenc');
        await page.keyboard.press('Escape');
        await expect(sheet).toBeHidden();
        await page.keyboard.press('Escape');
        await expect(page).toHaveURL(/\/prague\/stop\/U1111Z1P/);

        await page.getByTestId('search-input').fill('9187');
        await page.getByTestId('search-item-vehicle-9187').click();
        await take.click();
        await expect(aboardRow).toBeVisible();
    });

    test('keeps the stop and the pin of a trip left for another vehicle and returned to', async ({ page }) => {
        await mockBoardAndVehicle(page, 'trip-2');
        await page.goto('/prague/stop/U1111Z1P');
        await page.getByTestId('departure-item-trip-1').click();
        await expect(page.getByTestId('pin-line-btn')).toBeVisible();
        await page.getByTestId('search-input').fill('9187');
        await page.getByTestId('search-item-vehicle-9187').click();
        await expect(page).toHaveURL(/\/trip\/trip-2/);
        await page.goBack();
        await expect(page).toHaveURL(/\/trip\/trip-1/);

        await expect(page.getByTestId('pin-line-btn')).toBeVisible();
        await page.getByRole('button', { name: /Take this trip|Jedu tímto spojem/ }).first().click();
        await expect(page.getByRole('dialog').getByRole('button', { name: /^(Get on|Nástup)/ })).toContainText('Florenc');
    });

    // Being aboard is not a stop: it is a separate action, and the stop list holds stops only.
    test('switches between being aboard and boarding at a later stop', async ({ page }) => {
        await mockTrip(page, { running: true });
        await page.goto('/prague/trip/trip-1/veh-1');
        await page.getByRole('button', { name: /Take this trip|Jedu tímto spojem/ }).first().click();
        const sheet = page.getByRole('dialog').filter({ has: page.getByTestId('my-trip-save') });
        const aboardRow = sheet.getByRole('button', { name: /^(On board|Ve voze)$/ });
        await aboardRow.click();
        await sheet.locator('li button').first().click();
        await expect(aboardRow).toHaveCount(0);
        await sheet.getByRole('button', { name: /I'm on board|Už jsem ve voze/ }).click();
        await expect(aboardRow).toBeVisible();
        await sheet.getByTestId('my-trip-save').click();
        await expect(sheet).toBeHidden();
        expect(await storedTrips(page)).toMatchObject([{ tripId: 'trip-1', board: null }]);
    });

    test('boards a trip not yet running at its first stop', async ({ page }) => {
        await mockTrip(page);
        await page.goto('/prague/trip/trip-1/veh-1');
        await page.getByRole('button', { name: /Take this trip|Jedu tímto spojem/ }).first().click();
        const sheet = page.getByRole('dialog').filter({ has: page.getByTestId('my-trip-save') });
        await sheet.getByRole('button', { name: /Get on|Nástup/ }).click();
        await sheet.getByRole('button', { name: /Change stop|Změnit zastávku/ }).click();
        await expect(sheet.locator('button[aria-pressed=true]')).toHaveText(/Hlavní nádraží/);
        await sheet.getByTestId('my-trip-save').click();
        await expect(sheet).toBeHidden();
        expect(await storedTrips(page)).toMatchObject([{ tripId: 'trip-1', board: { sequence: 1 } }]);
    });

    // The live data may not know yet that the vehicle runs; the user sitting in it does.
    test('takes the user aboard a trip the live data shows as not yet running', async ({ page }) => {
        await mockTrip(page);
        await page.goto('/prague/trip/trip-1/veh-1');
        await page.getByRole('button', { name: /Take this trip|Jedu tímto spojem/ }).first().click();
        const sheet = page.getByRole('dialog').filter({ has: page.getByTestId('my-trip-save') });
        await sheet.getByRole('button', { name: /Get on|Nástup/ }).click();
        await sheet.getByRole('button', { name: /I'm on board|Už jsem ve voze/ }).click();
        await expect(sheet.getByRole('button', { name: /^(On board|Ve voze)$/ })).toBeVisible();
        await sheet.getByTestId('my-trip-save').click();
        await expect(sheet).toBeHidden();
        expect(await storedTrips(page)).toMatchObject([{ tripId: 'trip-1', board: null }]);
        await expect(page.getByTestId('ride-bar')).toBeVisible();
    });

    test('edits a saved trip in place: still one trip, the new exit', async ({ page }) => {
        await mockTrip(page);
        await seedTrips(page, [savedTrip('trip-1')]);
        await page.goto('/prague/stop/U1111Z1P');
        await page.getByTestId('my-trip-chip').first().click();
        const sheet = page.getByRole('dialog').filter({ has: page.getByTestId('my-trip-save') });
        await sheet.getByRole('button', { name: /Get off|Výstup/ }).click();
        await sheet.getByRole('button', { name: /^Vysočanská/ }).click();
        await sheet.getByTestId('my-trip-save').click();
        await expect(sheet).toBeHidden();
        expect(await storedTrips(page)).toMatchObject([{ tripId: 'trip-1', exitSequence: 3, exitStopName: 'Vysočanská', board: { sequence: 1 } }]);
    });

    test('shares a trip before boarding with its boarding stop and exit in the link', async ({ page, context }) => {
        await context.grantPermissions(['clipboard-read', 'clipboard-write']);
        await mockTrip(page);
        await seedTrips(page, [savedTrip('trip-1')]);
        await page.goto('/prague/stop/U1111Z1P');
        const bar = page.getByTestId('boarding-bar');
        await expect(bar).toBeVisible();
        await bar.getByRole('button', { name: /Share trip|Sdílet cestu/ }).click();
        const shared = await page.evaluate(() => navigator.clipboard.readText());
        expect(shared).toContain('/prague/trip/trip-1/veh-1?board=1&exit=2');
        expect(shared).toContain('Hlavní nádraží');
        expect(shared).toContain('Florenc');
    });

    // One sheet at a time: on a phone My trip replaces the sheet's content, and closing it restores it.
    test('opens as a card in the phone sheet', async ({ page }) => {
        await page.setViewportSize({ width: 390, height: 844 });
        await mockTrip(page);
        await seedTrips(page, [savedTrip('trip-1')]);
        await page.goto('/prague/stop/U1111Z1P');
        await page.getByTestId('my-trip-chip').first().click();

        const panel = page.getByTestId('detail-panel');
        await expect(panel.getByTestId('my-trip-save')).toBeVisible();
        await expect(page.locator('[data-slot="dialog-content"]')).toHaveCount(0);
        // The card is as tall as its content: the sheet's top stands below the usual half height.
        await expect.poll(() => panel.evaluate(el => el.getBoundingClientRect().top)).toBeGreaterThan(844 * 0.44 + 1);
        await expect(panel.getByRole('button', { name: /End trip|Ukončit cestu/ })).toBeInViewport();
        await panel.getByTestId('detail-panel-close').click();
        await expect(page.getByTestId('departure-item-trip-1')).toBeVisible();
    });

    test('on a phone, a long stop list lifts the card to full height, scrolls, and keeps the save button on screen', async ({ page }) => {
        await page.setViewportSize({ width: 390, height: 844 });
        await mockTrip(page, { extraStops: 25 });
        await seedTrips(page, [savedTrip('trip-1')]);
        await page.goto('/prague/stop/U1111Z1P');
        await page.getByTestId('my-trip-chip').first().click();

        const panel = page.getByTestId('detail-panel');
        await panel.getByRole('button', { name: /Get off|Výstup/ }).click();
        await expect.poll(() => panel.evaluate(el => el.getBoundingClientRect().top)).toBeLessThan(844 * 0.2);
        await expect(panel.getByTestId('my-trip-save')).toBeInViewport();

        const lastStop = panel.getByRole('button', { name: /^Stop 25/ });
        await expect(lastStop).not.toBeInViewport();
        await lastStop.scrollIntoViewIfNeeded();
        await expect(lastStop).toBeInViewport();
        await expect(panel.getByTestId('my-trip-save')).toBeInViewport();
    });

    test('stacks two trips behind a tab and fans them out', async ({ page }) => {
        await mockTrip(page);
        await seedTrips(page, [savedTrip('trip-1'), savedTrip('trip-2')]);
        await page.goto('/prague/stop/U1111Z1P');
        const tab = page.getByRole('button', { name: /Show all trips|Rozbalit cesty/ });
        await expect(tab).toContainText('+1');
        await tab.click();
        await expect(page.getByTestId('boarding-bar')).toHaveCount(2);
        await expect(page.getByTestId('boarding-bar').nth(1)).toBeVisible();
    });

    // A trip taken from a shared board may be another network's than the selected region.
    test('shows a trip of another network beside the region\'s own', async ({ page }) => {
        await mockTrip(page);
        await seedTrips(page, [savedTrip('trip-1'), savedTrip('trip-b', 'brno')]);
        await page.goto('/prague/stop/U1111Z1P');
        await expect(page.getByTestId('boarding-bar')).toHaveCount(2);
        expect((await storedTrips(page)).map((t: { tripId: string }) => t.tripId)).toEqual(['trip-1', 'trip-b']);
    });
});
