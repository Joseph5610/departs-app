import { test, expect, type Page } from '../fixtures/test';
import { mockCityStops, mockCoverage, mockPlaces } from '../fixtures/stops';
import { SearchPage } from '../page-objects/SearchPage';

/** Uherské Hradiště, which IDS JMK and IDZK both serve, and Kunovice next to it, which only IDZK does. */
const HRADISTE: [number, number] = [17.4672, 49.0700];
const KUNOVICE: [number, number] = [17.4700, 49.0450];

const openBrnoAtBorder = async (page: Page) => {
    await page.addInitScript(() => {
        window.localStorage.setItem('departs-preferences', JSON.stringify({ state: { hasSeenWelcome: true, selectedCity: 'brno' }, version: 0 }));
    });
    await mockCityStops(page, 'brno', {
        stations: [{ id: 'U31027', name: 'Uherské Hradiště', pos: HRADISTE }],
        platforms: [{ id: 'U31027Z1', station: 'U31027', pos: HRADISTE, code: '1', routes: ['brno-s5'] }],
        routes: { 'brno-s5': { name: 'S5', type: 'train', route_color: '#C1193A' } },
    });
    await mockCityStops(page, 'idzk', {
        stations: [
            { id: 'STCZ36575', name: 'Uherské Hradiště', pos: HRADISTE },
            { id: 'ST500', name: 'Kunovice, náměstí', pos: KUNOVICE },
        ],
        platforms: [
            { id: 'VLAK-CZ36575', station: 'STCZ36575', pos: HRADISTE, routes: ['idzk-s5'] },
            { id: 'P500', station: 'ST500', pos: KUNOVICE, routes: ['idzk-bus'] },
        ],
        routes: {
            'idzk-s5': { name: 'S5', type: 'train', route_color: '#65BC44' },
            'idzk-bus': { name: '20', type: 'bus', route_color: '#102D69' },
        },
    });
    await mockPlaces(page, { networks: ['brno', 'idzk'], stations: [['U31027', 'STCZ36575']], platforms: [['U31027Z1', 'VLAK-CZ36575']] });
    await mockCoverage(page, 'brno', HRADISTE);
    await mockCoverage(page, 'idzk', HRADISTE);
    await page.route('**/api/*/departures*', route => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ departures: [] }) }));
    await page.route('**/api/*/vehicles*', route => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ type: 'FeatureCollection', features: [] }) }));
    await page.goto('/brno/stop/U31027?beta=idzk');
};

test.describe('Searching beside a neighbouring network', () => {
    test('finds the neighbour\'s stop, named with its network, and opens it there', async ({ page }) => {
        await page.route('https://photon.komoot.io/**', route => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ type: 'FeatureCollection', features: [] }) }));
        await openBrnoAtBorder(page);
        const search = new SearchPage(page);
        await expect(page.getByTestId('detail-panel-close')).toBeVisible({ timeout: 30000 });

        await search.search('Kunovice');
        const result = page.getByTestId('search-item-res-stop-ST500');
        await expect(result).toBeVisible({ timeout: 15000 });
        await expect(result).toContainText('IDZK');
        await result.click();

        await expect(page).toHaveURL(/\/idzk\/stop\/ST500/, { timeout: 15000 });
    });

    test('lists a stop both networks have once, as the selected network\'s', async ({ page }) => {
        await page.route('https://photon.komoot.io/**', route => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ type: 'FeatureCollection', features: [] }) }));
        await openBrnoAtBorder(page);
        await expect(page.getByTestId('detail-panel-close')).toBeVisible({ timeout: 30000 });

        await new SearchPage(page).search('Uherské Hradiště');
        await expect(page.getByTestId('search-item-res-stop-U31027')).toBeVisible({ timeout: 15000 });
        await expect(page.getByTestId('search-item-res-stop-STCZ36575')).toHaveCount(0);
    });

    test('searches places across the neighbour\'s area too', async ({ page }) => {
        const bboxes: string[] = [];
        await page.route('https://photon.komoot.io/**', route => {
            bboxes.push(new URL(route.request().url()).searchParams.get('bbox') ?? '');
            return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ type: 'FeatureCollection', features: [] }) });
        });
        await openBrnoAtBorder(page);
        await expect(page.getByTestId('detail-panel-close')).toBeVisible({ timeout: 30000 });

        await new SearchPage(page).search('Kunovice');
        await expect.poll(() => bboxes.at(-1), { timeout: 15000 }).toBe('16.44,48.86,18.43,49.57');
    });
});
