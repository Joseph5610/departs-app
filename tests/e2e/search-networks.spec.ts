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

    test('searches places across Czechia and Slovakia, those near the middle of the map first', async ({ page }) => {
        const asked: URLSearchParams[] = [];
        await page.route('https://photon.komoot.io/**', route => {
            asked.push(new URL(route.request().url()).searchParams);
            return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ type: 'FeatureCollection', features: [] }) });
        });
        await openBrnoAtBorder(page);
        await expect(page.getByTestId('detail-panel-close')).toBeVisible({ timeout: 30000 });

        // The map stands at the opened stop, tens of kilometres from the region's centre, once it has flown there.
        await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('departs-last-view') ?? 'null')?.state.savedCamera?.lng), { timeout: 20000 }).toBeGreaterThan(17.3);

        await new SearchPage(page).search('Karlštejn');
        await expect.poll(() => asked.at(-1)?.get('q'), { timeout: 15000 }).toBe('Karlštejn');
        const last = asked.at(-1)!;
        expect(last.getAll('countrycode')).toEqual(['CZ', 'SK']);
        expect(last.has('bbox')).toBe(false);
        expect(Math.abs(Number(last.get('lon')) - 17.46)).toBeLessThan(0.1);
        expect(Math.abs(Number(last.get('lat')) - 49.07)).toBeLessThan(0.1);
    });

    // Karlštejn found from Brno: the map lands among PID's stops, so PID is the region without another pan.
    test('moves the region to a picked place\'s network once the map is there', async ({ page }) => {
        const KARLSTEJN: [number, number] = [14.1881, 49.9395];
        await page.route('https://photon.komoot.io/**', route => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({
            type: 'FeatureCollection',
            features: [{ type: 'Feature', geometry: { type: 'Point', coordinates: KARLSTEJN }, properties: { osm_id: 1, osm_type: 'W', osm_key: 'historic', osm_value: 'castle', name: 'Karlštejn', city: 'Karlštejn', country: 'Česko', countrycode: 'CZ' } }],
        }) }));
        await openBrnoAtBorder(page);
        await mockCoverage(page, 'prague', KARLSTEJN);
        await expect(page.getByTestId('detail-panel-close')).toBeVisible({ timeout: 30000 });

        await new SearchPage(page).search('Karlštejn');
        await page.getByTestId(/^search-item-place-/).first().click();

        await expect(page).toHaveURL(url => url.pathname === '/prague' || url.pathname === '/', { timeout: 20000 });
        await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('departs-last-view') ?? 'null')?.state.savedCamera?.lng), { timeout: 20000 }).toBeCloseTo(KARLSTEJN[0], 1);
    });
});
