import { test, expect, type Page } from '../fixtures/test';
import { COVERAGE_CELL, COVERAGE_COUNT, mockCityStops, mockCoverage, mockPlaces } from '../fixtures/stops';
import { MapPage } from '../page-objects/MapPage';
import { SearchPage } from '../page-objects/SearchPage';

/** Uherské Hradiště, which IDS JMK and IDZK both serve, and Kunovice next to it, which only IDZK does. */
const HRADISTE: [number, number] = [17.4672, 49.0700];
const KUNOVICE: [number, number] = [17.4700, 49.0450];
const BRNO: [number, number] = [16.6128, 49.1905];

const cellOf = ([lng, lat]: [number, number]) => `${Math.floor(lng / COVERAGE_CELL)}|${Math.floor(lat / COVERAGE_CELL)}`;

/** The shared station stands `at`; `covered`, when given, are the cells where IDZK has only stops Brno has too. */
const openBrnoAtBorder = async (page: Page, { at = HRADISTE, path = '/brno/stop/U31027', covered, isBrnoDown = false, idzkHeldBy }: { at?: [number, number]; path?: string; isBrnoDown?: boolean; idzkHeldBy?: Promise<void>; covered?: Record<string, number> } = {}) => {
    await page.addInitScript(() => {
        window.localStorage.setItem('departs-preferences', JSON.stringify({ state: { hasSeenWelcome: true, selectedCity: 'brno' }, version: 0 }));
    });
    await mockCityStops(page, 'brno', {
        stations: [{ id: 'U31027', name: 'Uherské Hradiště', pos: at }],
        platforms: [{ id: 'U31027Z1', station: 'U31027', pos: at, code: '1', routes: ['brno-s5'] }],
        routes: { 'brno-s5': { name: 'S5', type: 'train', route_color: '#C1193A' } },
    });
    await mockCityStops(page, 'idzk', {
        stations: [
            { id: 'STCZ36575', name: 'Uherské Hradiště', pos: at },
            { id: 'ST500', name: 'Kunovice, náměstí', pos: KUNOVICE },
        ],
        platforms: [
            { id: 'VLAK-CZ36575', station: 'STCZ36575', pos: at, routes: ['idzk-s5'] },
            { id: 'P500', station: 'ST500', pos: KUNOVICE, routes: ['idzk-bus'] },
        ],
        routes: {
            'idzk-s5': { name: 'S5', type: 'train', route_color: '#65BC44' },
            'idzk-bus': { name: '20', type: 'bus', route_color: '#102D69' },
        },
    });
    await mockPlaces(page, { networks: ['brno', 'idzk'], stations: [['U31027', 'STCZ36575']], platforms: [['U31027Z1', 'VLAK-CZ36575']],
        ...(covered && { covered: [{ stations: {}, platforms: {} }, { stations: covered, platforms: covered }] }) });
    await mockCoverage(page, 'brno', at);
    await mockCoverage(page, 'idzk', at);
    await page.route('**/api/*/departures*', route => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ departures: [] }) }));
    await page.route('**/api/*/vehicles*', route => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ type: 'FeatureCollection', features: [] }) }));
    if (isBrnoDown) await page.route(/\/brno\/[^/]+\/stops\.json$/, route => route.fulfill({ status: 500 }));
    if (idzkHeldBy) await page.route(/\/idzk\/[^/]+\/stops\.json$/, async (route) => { await idzkHeldBy; await route.fallback(); });
    await page.goto(`${path}?beta=idzk`);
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

    test('downloads the neighbour\'s stops only for the search while the map shows none of its own', async ({ page }) => {
        await page.route('https://photon.komoot.io/**', route => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ type: 'FeatureCollection', features: [] }) }));
        const downloads: string[] = [];
        page.on('request', (request) => { if (/\/idzk\/[^/]+\/stops\.json$/.test(request.url())) downloads.push(request.url()); });
        const coverage = page.waitForResponse(/\/idzk\/[^/]+\/coverage\.json$/);
        const places = page.waitForResponse(/\/places\/[^/]+\/places\.json$/);
        // Only the map: the board of a shared stop reads the neighbour's stops itself.
        await openBrnoAtBorder(page, { at: BRNO, path: '/brno', covered: { [cellOf(BRNO)]: COVERAGE_COUNT } });
        await Promise.all([coverage, places]);
        // The map asks for a neighbour's stops only once its view has settled.
        await page.waitForTimeout(3000);
        expect(downloads).toEqual([]);

        await new SearchPage(page).search('Kunovice');
        await expect(page.getByTestId('search-item-res-stop-ST500')).toBeVisible({ timeout: 15000 });
        expect(downloads).toHaveLength(1);
    });

    test('draws the neighbour\'s stops where the region\'s own cannot be loaded', async ({ page }) => {
        const neighbour = page.waitForRequest(/\/idzk\/[^/]+\/stops\.json$/, { timeout: 30000 });
        await openBrnoAtBorder(page, { at: BRNO, path: '/brno', covered: { [cellOf(BRNO)]: COVERAGE_COUNT }, isBrnoDown: true });
        await neighbour;
    });

    test('says nothing was found only once the neighbour\'s stops have loaded', async ({ page }) => {
        await page.route('https://photon.komoot.io/**', route => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ type: 'FeatureCollection', features: [] }) }));
        let release = () => {};
        const held = new Promise<void>((resolve) => { release = resolve; });
        await openBrnoAtBorder(page, { at: BRNO, path: '/brno', covered: { [cellOf(BRNO)]: COVERAGE_COUNT }, idzkHeldBy: held });
        const asked = page.waitForRequest(/\/idzk\/[^/]+\/stops\.json$/);

        await new SearchPage(page).search('Kunovice');
        await asked;
        await page.waitForTimeout(1500);
        await expect(page.getByText(/^(No results|Nic nenalezeno|Nič sa nenašlo)$/)).toHaveCount(0);

        release();
        await expect(page.getByTestId('search-item-res-stop-ST500')).toBeVisible({ timeout: 15000 });
    });

    test('lists a stop both networks have once, as the selected network\'s', async ({ page }) => {
        await page.route('https://photon.komoot.io/**', route => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ type: 'FeatureCollection', features: [] }) }));
        await openBrnoAtBorder(page);
        await expect(page.getByTestId('detail-panel-close')).toBeVisible({ timeout: 30000 });

        await new SearchPage(page).search('Uherské Hradiště');
        await expect(page.getByTestId('search-item-res-stop-U31027')).toBeVisible({ timeout: 15000 });
        await expect(page.getByTestId('search-item-res-stop-STCZ36575')).toHaveCount(0);
    });

    test('finds the neighbour\'s line and vehicle, named with its network, and opens the vehicle there', async ({ page }) => {
        await page.route('https://photon.komoot.io/**', route => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ type: 'FeatureCollection', features: [] }) }));
        await openBrnoAtBorder(page);
        await page.route('**/api/idzk/vehicles*', route => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({
            type: 'FeatureCollection',
            features: [{ type: 'Feature', geometry: { type: 'Point', coordinates: KUNOVICE }, properties: { gtfs_trip_id: 'IDZK-1', vehicle_id: '7001', route_short_name: '20', route_type: 'bus', delay: 0, state_position: 'on_track', bearing: 0 } }],
        }) }));
        await expect(page.getByTestId('detail-panel-close')).toBeVisible({ timeout: 30000 });

        const search = new SearchPage(page);
        await search.search('20');
        await expect(page.getByTestId('search-item-line-20')).toContainText('IDZK', { timeout: 15000 });

        // S5 runs in both, and the filter shows both.
        await search.search('S5');
        await expect(page.getByTestId('search-item-line-S5')).toContainText('IDS JMKIDZK', { timeout: 15000 });

        await search.search('7001');
        const result = page.getByTestId('search-item-vehicle-7001');
        await expect(result).toContainText('IDZK', { timeout: 20000 });
        await result.click();
        await expect(page).toHaveURL(/\/idzk\/trip\/IDZK-1\/7001/, { timeout: 15000 });
        // The region stays the one the search was made from.
        expect(await page.evaluate(() => JSON.parse(localStorage.getItem('departs-preferences')!).state.selectedCity)).toBe('brno');
    });

    test('offers the neighbour\'s alerts and downloads them only once picked', async ({ page }) => {
        const asked: string[] = [];
        await openBrnoAtBorder(page);
        await page.route('**/api/*/alerts*', route => {
            const city = new URL(route.request().url()).pathname.split('/')[2];
            asked.push(city);
            return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ alerts: [{ type: 'exclusion', title: `Výluka ${city}`, description: null, valid_from: null, valid_to: null, link: '', guid: city }] }) });
        });
        await expect(page.getByTestId('detail-panel-close')).toBeVisible({ timeout: 30000 });
        await page.getByTestId('detail-panel-close').click();

        await new MapPage(page).openAlerts();
        const alerts = page.getByTestId('alerts-modal-content');
        await expect(alerts.getByText('Výluka brno')).toBeVisible({ timeout: 15000 });
        expect(asked).not.toContain('idzk');

        await alerts.getByTestId('title-menu').click();
        await page.getByRole('menuitemradio', { name: 'IDZK' }).click();
        await expect(alerts.getByText('Výluka idzk')).toBeVisible({ timeout: 15000 });
        await expect(alerts.getByText('1 alert', { exact: true })).toBeVisible();
        await expect(alerts.getByText('Výluka brno')).toHaveCount(0);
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
