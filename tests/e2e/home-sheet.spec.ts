import { test, expect, type BrowserContext } from '../fixtures/test';
import { hlavniNadrazi, mockStops, singlePlatformStations } from '../fixtures/stops';

const HERE = { latitude: 50.0995, longitude: 14.4385 };

const at = (northM: number): [number, number] => [HERE.longitude, HERE.latitude + northM / 111_195];

const TRAM_17 = { L17: { name: '17', type: 'tram', route_color: '7A0603' } };

const departure = (stopId: string, i: number) => {
    const when = new Date(Date.now() + (i + 2) * 60_000).toISOString();
    return { tripId: `${stopId}-${i}`, stopId: `station-${stopId}:${stopId}`, line: '17', headsign: 'Modřany', type: 'tram', scheduled: when, timestamp: when, delay: 0 };
};

/** A phone on the Prague home with two tram stops nearby; `departingFrom` are those with trams coming. */
const openPhone = async (context: BrowserContext, favoriteStops: string[] = [], departingFrom: string[] = ['S1', 'S2']) => {
    const page = await context.newPage();
    await page.addInitScript((favorites) => {
        // Seeded once, so a reload keeps what the test changed.
        if (window.localStorage.getItem('departs-preferences')) return;
        window.localStorage.setItem('departs-preferences', JSON.stringify({
            state: { hasSeenWelcome: true, selectedCity: 'prague', favoriteStops: favorites.map(stopId => ({ city: 'prague', stopId })) },
            version: 0
        }));
    }, favoriteStops);
    await mockStops(page, {
        ...singlePlatformStations([
            { id: 'S1', name: 'Vltavská', pos: at(40), routes: ['L17'] },
            { id: 'S2', name: 'Tusarova', pos: at(300), routes: ['L17'] },
        ]),
        entrances: [{ id: 'E1', station: 'station-S1', name: 'E1', pos: at(5) }],
        routes: TRAM_17,
    });
    await page.route('**/api/*/departures*', route => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ departures: departingFrom.flatMap(id => [departure(id, 0), departure(id, 1)]) }) }));
    await page.goto('/prague');
    return page;
};

test.describe('Mobile home sheet', () => {
    test('drops the glass under increased contrast', async ({ browser }) => {
        const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, contrast: 'more' });
        const page = await openPhone(context);

        const glass = page.locator('[data-slot="drawer-glass"]');
        await expect(glass).toBeAttached({ timeout: 30000 });
        await expect(glass).toHaveCSS('backdrop-filter', 'none');
        await context.close();
    });

    // Like Apple's minimizing bars: down folds it, a run back up restores it, and a new height starts open.
    test('folds the board toolbar while scrolling down and restores it', async ({ browser }) => {
        const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
        const page = await context.newPage();
        await page.addInitScript(() => {
            window.localStorage.setItem('departs-preferences', JSON.stringify({ state: { hasSeenWelcome: true, selectedCity: 'prague' }, version: 0 }));
        });
        await mockStops(page, hlavniNadrazi());
        const at = (minutes: number) => new Date(Date.now() + minutes * 60_000).toISOString();
        const departures = Array.from({ length: 24 }, (_, i) => ({ tripId: `trip-${i}`, line: String(i + 1), headsign: `Direction ${i}`, type: '3', scheduled: at(i + 1), timestamp: at(i + 1), delay: 0 }));
        await page.route('**/api/*/departures*', route => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ departures }) }));
        await page.goto('/prague/stop/U1111Z1P');

        const toolbar = page.getByTestId('sheet-toolbar');
        const width = () => toolbar.evaluate(el => Math.round(el.getBoundingClientRect().width));
        const scrollBy = (top: number) => page.evaluate(by => { document.querySelector('.scroll-edge')!.scrollTop += by; }, top);
        await expect(toolbar).toBeVisible({ timeout: 30000 });
        await expect(toolbar.getByTestId('share-btn')).toBeVisible();
        await expect(toolbar).toHaveCSS('height', '48px');
        await expect.poll(width).toBe(136);

        await page.getByTestId('home-sheet-grabber').click();
        await expect.poll(async () => (await page.locator('[data-slot="drawer-glass"]').boundingBox())!.y).toBeLessThan(150);
        await scrollBy(300);
        await expect.poll(width).toBe(48);
        await expect(toolbar.getByTestId('favorite-btn')).toHaveAttribute('tabindex', '-1');
        // Folded, the menu carries the favourite and share it hides.
        await toolbar.getByTestId('more-options-btn').click();
        await expect(page.getByTestId('menu-favorite')).toBeVisible();
        await expect(page.getByTestId('menu-share')).toBeVisible();
        await page.keyboard.press('Escape');
        await expect(page.getByTestId('menu-share')).toBeHidden();

        await scrollBy(-10);
        await page.waitForTimeout(200);
        expect(await width()).toBe(48);
        await scrollBy(-60);
        await expect.poll(width).toBe(136);

        // At the peek only the title shows, whatever mounts while the sheet stays there.
        await page.getByTestId('home-sheet-grabber').focus();
        await page.keyboard.press('ArrowDown');
        await page.keyboard.press('ArrowDown');
        await expect(toolbar).toBeHidden();
        await page.evaluate(() => { history.pushState({}, '', '/prague/stop/U1111Z1P?x=1'); dispatchEvent(new PopStateEvent('popstate')); });
        await expect(toolbar).toBeHidden();
        await expect(page.getByTestId('board-walk')).toBeHidden();
        await context.close();
    });

    // The peek is a capsule floating over the map; every higher detent is the same sheet, edge to edge.
    test('morphs from the peek capsule to the full-width sheet', async ({ browser }) => {
        const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
        const page = await openPhone(context);

        const glass = page.locator('[data-slot="drawer-glass"]');
        const field = page.getByTestId('search-trigger').locator('..');
        await expect(field).toBeVisible({ timeout: 30000 });

        await expect(glass).toHaveCSS('left', '12px');
        await expect(glass).toHaveCSS('height', '68px');
        await expect(glass).toHaveCSS('border-top-left-radius', '34px');
        await expect(glass).toHaveCSS('border-bottom-left-radius', '34px');
        await expect(field).toHaveCSS('height', '44px');
        const peek = await glass.boundingBox();
        expect(844 - (peek!.y + peek!.height)).toBe(12);
        const fieldBox = await field.boundingBox();
        expect(fieldBox!.x - peek!.x).toBe(12);
        expect(fieldBox!.y - peek!.y).toBe(12);

        // Dragged down at the peek it gives a little and comes back, rather than leaving the screen.
        const grabber = (await page.getByTestId('home-sheet-grabber').boundingBox())!;
        await page.mouse.move(grabber.x + grabber.width / 2, grabber.y + grabber.height / 2);
        await page.mouse.down();
        await page.mouse.move(grabber.x + grabber.width / 2, grabber.y + 200, { steps: 8 });
        const dragged = (await glass.boundingBox())!;
        expect(dragged.y - peek!.y).toBeGreaterThan(0);
        expect(dragged.y - peek!.y).toBeLessThanOrEqual(14);
        expect(dragged.height).toBe(68);
        await page.mouse.up();
        await expect.poll(async () => (await glass.boundingBox())!.y).toBe(peek!.y);

        await page.getByTestId('home-sheet-grabber').click();
        await expect(glass).toHaveCSS('left', '0px');
        await expect(glass).toHaveCSS('border-top-left-radius', '38px');
        await expect(glass).toHaveCSS('border-bottom-left-radius', '0px');
        await expect(page.getByTestId('home-sheet-grabber')).toHaveCSS('height', '16px');

        await page.getByTestId('home-sheet-grabber').click();
        await expect.poll(async () => (await glass.boundingBox())!.y).toBeLessThan(150);
        await context.close();
    });

    test('peeks with the search field and the map controls, and gives way to a stop board', async ({ browser }) => {
        const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
        const page = await openPhone(context, ['S2']);

        const sheet = page.getByTestId('home-sheet');
        await expect(sheet).toBeVisible({ timeout: 30000 });
        await expect(sheet.getByTestId('search-trigger')).toBeVisible();
        await expect(page.getByTestId('search-overlay')).toHaveCSS('opacity', '0');
        await expect(sheet.getByTestId('map-locate-btn')).toBeVisible();

        await page.getByTestId('home-sheet-grabber').click();
        await expect(sheet.getByRole('heading', { name: 'Favorites' })).toBeInViewport();

        await sheet.getByRole('button', { name: 'Tusarova' }).click();
        await expect(page.getByTestId('detail-panel')).toBeVisible();
        await expect(page).toHaveURL(/\/prague\/stop\/S2/);
        await expect(sheet).toBeHidden();
        await context.close();
    });

    // The field sits at the top so the iOS keyboard never has to scroll the sheet to reveal it.
    test('searches in a full-screen layer with the field at the top', async ({ browser }) => {
        const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
        const page = await openPhone(context);

        await page.getByTestId('search-trigger').click({ timeout: 30000 });
        const overlay = page.getByTestId('search-overlay');
        const input = overlay.getByTestId('search-input');
        await expect(overlay).toHaveCSS('opacity', '1');
        await expect(input).toBeFocused();
        expect((await input.boundingBox())!.y).toBeLessThan(100);

        await input.fill('Tusar');
        // A name finds the station, which opens its own board.
        await page.locator('[data-testid="search-item-res-stop-station-S2"]').click();
        await expect(page).toHaveURL(/\/prague\/stop\/station-S2$/);
        await expect(page.getByTestId('search-overlay')).toHaveCount(0);
        await context.close();
    });

    // A line filter shows on the map, so the sheet gets out of the way and the search button carries the filter.
    test('drops the sheet to its peek after a line filter and clears it from the search button', async ({ browser }) => {
        const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
        const page = await openPhone(context);
        const sheet = page.getByTestId('home-sheet');
        await expect(sheet).toBeVisible({ timeout: 30000 });
        const peekTop = Math.round((await sheet.boundingBox())!.y);

        await page.getByTestId('home-sheet-grabber').click();
        await expect.poll(async () => Math.round((await sheet.boundingBox())!.y)).toBeLessThan(peekTop);

        await page.getByTestId('search-trigger').click();
        await page.getByTestId('search-input').fill('17');
        await page.getByTestId('search-input').press('Enter');

        await expect(page.getByTestId('search-overlay')).toHaveCSS('opacity', '0');
        await expect.poll(async () => Math.round((await sheet.boundingBox())!.y)).toBe(peekTop);
        await expect(page.getByTestId('search-trigger')).toContainText('17');

        await page.getByTestId('search-clear-selection').click();
        await expect(page.getByTestId('search-clear-selection')).toHaveCount(0);
        await context.close();
    });

    // Entrances share the station's spot but open no board, so only served stops are listed.
    test('lists the served stops nearest the user', async ({ browser }) => {
        const context = await browser.newContext({
            viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true,
            geolocation: HERE, permissions: ['geolocation'],
        });
        const page = await openPhone(context);

        await expect(page.getByTestId('home-sheet')).toBeVisible({ timeout: 30000 });
        await page.getByTestId('home-sheet-grabber').click();

        const rows = page.locator('[data-testid^="nearby-stop-"]');
        await expect(rows).toHaveCount(2);
        await expect(rows.first()).toHaveAttribute('data-testid', 'nearby-stop-S1');
        await context.close();
    });

    // A sideways swipe is the cards' scroll wherever it starts, a departure row included, and opens nothing.
    test('swipes the cards from a departure row', async ({ browser }) => {
        const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
        const page = await openPhone(context, ['S1', 'S2']);

        await expect(page.getByTestId('home-sheet')).toBeVisible({ timeout: 30000 });
        await page.getByTestId('home-sheet-grabber').click();
        const row = page.locator('[data-testid^="favorite-departure-"]').first();
        await expect(row).toBeVisible();
        await page.waitForTimeout(800);
        const box = (await row.boundingBox())!;
        const cdp = await context.newCDPSession(page);
        const [x, y] = [box.x + box.width * 0.7, box.y + box.height / 2];
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
        for (let i = 1; i <= 12; i++) {
            await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x - i * 22, y: y + i }] });
            await page.waitForTimeout(16);
        }
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });

        await expect.poll(() => page.getByTestId('home-card-carousel').evaluate(el => el.scrollLeft)).toBeGreaterThan(0);
        await expect(page).not.toHaveURL(/\/trip\//);
        await context.close();
    });

    // At night a stop nearby with nothing leaving is no use, so it is not offered.
    test('leaves out nearby stops with nothing leaving', async ({ browser }) => {
        const context = await browser.newContext({
            viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true,
            geolocation: HERE, permissions: ['geolocation'],
        });
        const page = await openPhone(context, [], ['S2']);

        await expect(page.getByTestId('home-sheet')).toBeVisible({ timeout: 30000 });
        await page.getByTestId('home-sheet-grabber').click();

        const rows = page.locator('[data-testid^="nearby-stop-"]');
        await expect(rows).toHaveCount(1);
        await expect(rows).toContainText('Tusarova');
        await context.close();
    });

    // A favourite shows once, as a card, not again among the nearby stops.
    test('shows favourites as cards that open their board, and leaves them out of nearby', async ({ browser }) => {
        const context = await browser.newContext({
            viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true,
            geolocation: HERE, permissions: ['geolocation'],
        });
        const page = await openPhone(context, ['S2']);

        await expect(page.getByTestId('home-sheet')).toBeVisible({ timeout: 30000 });
        await page.getByTestId('home-sheet-grabber').click();

        const card = page.locator('[data-testid^="favorite-mini-stop-"]');
        await expect(card).toHaveCount(1);
        await expect(card).toContainText('Tusarova');
        await expect(page.locator('[data-testid^="nearby-stop-"]')).toHaveCount(1);
        await expect(page.locator('[data-testid^="nearby-stop-"]')).toContainText('Vltavská');

        await card.getByText('Tusarova').click();
        await expect(page).toHaveURL(/\/stop\//);
        await context.close();
    });

    // Edited from the bottom of the sheet: a hidden section stays hidden and a moved one keeps its place after a reload.
    test('hides and reorders home sections, and keeps the layout', async ({ browser }) => {
        const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
        const page = await openPhone(context, ['S2']);
        const order = () => page.locator('[data-testid^="home-section-"]').evaluateAll(els => els.map(el => el.getAttribute('data-testid')!.replace('home-section-', '')));

        await expect(page.getByTestId('home-sheet')).toBeVisible({ timeout: 30000 });
        // The sheet scrolls to its bottom only at full height: peek, middle, then full.
        await page.getByTestId('home-sheet-grabber').click();
        await page.getByTestId('home-sheet-grabber').click();
        await expect(page.getByTestId('home-section-nearby')).toBeAttached();

        await page.getByTestId('home-customize').click();
        await page.getByTestId('home-section-row-nearby').getByRole('switch').click();
        await expect(page.getByTestId('home-settings-row')).toHaveCount(0);
        await page.getByTestId('home-section-row-network').getByTestId('drag-handle').press('ArrowUp');
        await page.getByTestId('home-customize').click();

        await expect(page.getByTestId('home-sections-editor')).toHaveCount(0);
        await expect(page.getByTestId('home-section-nearby')).toHaveCount(0);
        expect(await order()).toEqual(['disruptions', 'favorites', 'network']);
        // No section of the layout, so nothing can hide the phone's only way to the settings.
        await expect(page.getByTestId('home-settings-row')).toBeVisible();

        await page.reload();
        await expect(page.getByTestId('home-sheet')).toBeVisible({ timeout: 30000 });
        await page.getByTestId('home-sheet-grabber').click();
        await expect(page.getByTestId('home-section-favorites')).toBeAttached();
        expect(await order()).toEqual(['disruptions', 'favorites', 'network']);
        await context.close();
    });

    // A card lifts the sheet only while it is open; closing it gives the home back the height it had.
    test('returns to the peek after a stop opened from it is nudged and closed', async ({ browser }) => {
        const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
        const page = await openPhone(context);
        const sheet = page.getByTestId('home-sheet');
        await expect(sheet).toBeVisible({ timeout: 30000 });
        const peekTop = Math.round((await sheet.boundingBox())!.y);

        await page.getByTestId('search-trigger').click();
        await page.getByTestId('search-input').fill('Tusar');
        await page.locator('[data-testid="search-item-res-stop-station-S2"]').click();
        const panel = page.getByTestId('detail-panel');
        await expect(panel).toBeVisible();
        await expect.poll(async () => Math.round((await panel.boundingBox())!.y)).toBeLessThan(peekTop);

        // A drag released back on the same height is reported as a snap change, like a sloppy tap.
        const grabber = (await page.getByTestId('home-sheet-grabber').boundingBox())!;
        await page.mouse.move(grabber.x + grabber.width / 2, grabber.y + grabber.height / 2);
        await page.mouse.down();
        await page.mouse.move(grabber.x + grabber.width / 2, grabber.y + grabber.height / 2 + 30, { steps: 5 });
        await page.mouse.up();

        await page.getByTestId('detail-panel-close').click();
        await expect.poll(async () => Math.round((await sheet.boundingBox())!.y)).toBe(peekTop);
        await context.close();
    });
});
