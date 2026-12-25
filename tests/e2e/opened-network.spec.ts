import { test, expect, type Page } from '../fixtures/test';
import { mockCityStops, mockCoverage, mockPlaces } from '../fixtures/stops';

/** Uherské Hradiště, which IDS JMK and IDZK both serve, and Kunovice next to it, which only IDZK does. */
const HRADISTE: [number, number] = [17.4672, 49.0700];
const KUNOVICE: [number, number] = [17.4700, 49.0450];
const MIN = 60_000;

const json = (body: unknown) => ({ status: 200, contentType: 'application/json', body: JSON.stringify(body) });
const at = (minutes: number) => new Date(Date.now() + minutes * MIN).toISOString();
const clock = (minutes: number) => new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Prague', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }).format(Date.now() + minutes * MIN);
const stop = (sequence: number, id: string, name: string, coordinates: [number, number], minutes: number) => ({
    type: 'Feature',
    geometry: { type: 'Point', coordinates },
    properties: { stop_id: id, stop_name: name, stop_sequence: sequence, arrival_time: clock(minutes), departure_time: clock(minutes) },
});

/** Opens Brno's board of Uherské Hradiště, then IDZK's train on it; `details` collects the trip details asked for, by city. `stored` is the region of the last visit. */
const openIdzkTrain = async (page: Page, stored = 'brno') => {
    const details = new Set<string>();
    await page.addInitScript((selectedCity) => {
        if (!localStorage.getItem('departs-preferences')) localStorage.setItem('departs-preferences', JSON.stringify({ state: { hasSeenWelcome: true, selectedCity, unlockedCities: ['idzk'] }, version: 0 }));
    }, stored);
    await mockCityStops(page, 'brno', {
        stations: [{ id: 'U31027', name: 'Uherské Hradiště', pos: HRADISTE }],
        platforms: [{ id: 'U31027Z1', station: 'U31027', pos: HRADISTE, code: '1', routes: ['brno-s5'] }],
        routes: { 'brno-s5': { name: 'S5', type: 'train', route_color: '#C1193A' } },
    });
    await mockCityStops(page, 'idzk', {
        stations: [{ id: 'STCZ36575', name: 'Uherské Hradiště', pos: HRADISTE }, { id: 'ST500', name: 'Kunovice', pos: KUNOVICE }],
        platforms: [
            { id: 'VLAK-CZ36575', station: 'STCZ36575', pos: HRADISTE, routes: ['idzk-r18'] },
            { id: 'P500', station: 'ST500', pos: KUNOVICE, routes: ['idzk-r18'] },
        ],
        routes: { 'idzk-r18': { name: 'R18', type: 'train', route_color: '#145651' } },
    });
    await mockPlaces(page, { networks: ['brno', 'idzk'], stations: [['U31027', 'STCZ36575']], platforms: [['U31027Z1', 'VLAK-CZ36575']] });
    await mockCoverage(page, 'brno', HRADISTE);
    await mockCoverage(page, 'idzk', HRADISTE, KUNOVICE);
    await page.route('**/api/brno/departures*', route => route.fulfill(json({ departures: [] })));
    await page.route('**/api/idzk/departures*', route => route.fulfill(json({ departures: [{
        tripId: 'idzk-r18', line: 'R18', headsign: 'Luhačovice', type: 'train', directionId: '0', isCanceled: false,
        scheduled: at(9), timestamp: at(9), delay: 0, stopId: 'STCZ36575', platformStopId: 'VLAK-CZ36575',
    }] })));
    await page.route('**/api/*/vehicles*', route => route.fulfill(json({ type: 'FeatureCollection', features: [] })));
    await page.route('**/api/*/vehicle-detail*', route => {
        details.add(new URL(route.request().url()).pathname.split('/')[2] ?? '');
        return route.fulfill(json({
            gtfs_trip_id: 'idzk-r18', vehicle_id: null, route_short_name: 'R18', trip_headsign: 'Luhačovice', route_type: 'train', route_color: '145651',
            delay: 0, is_static_fallback: true, state_position: 'unknown', last_stop_sequence: null,
            stop_times: { features: [stop(1, 'VLAK-CZ36575', 'Uherské Hradiště', HRADISTE, 9), stop(2, 'P500', 'Kunovice', KUNOVICE, 14)] },
        }));
    });
    await page.goto('/brno/stop/U31027');
    await page.getByTestId('departure-item-idzk-r18').click({ timeout: 30000 });
    await expect(page).toHaveURL(/\/idzk\/trip\/idzk-r18/);
    await expect(page.getByText('Kunovice').first()).toBeVisible({ timeout: 15000 });
    return details;
};

test.describe('A trip of another network than the selected region', () => {
    test('is read from its own network and closes back to the region', async ({ page }) => {
        const details = await openIdzkTrain(page);
        expect([...details]).toEqual(['idzk']);

        await page.getByTestId('detail-panel-close').click();
        await expect(page).toHaveURL(/:\d+\/brno(\?|$)/);
    });

    test('opens a stop the region has too as the region\'s own', async ({ page }) => {
        await openIdzkTrain(page);

        await page.getByRole('button', { name: /Uherské Hradiště/ }).first().click();
        await expect(page).toHaveURL(/\/brno\/stop\/U31027Z1/);
        await expect(page.getByTestId('departure-item-idzk-r18')).toBeVisible({ timeout: 15000 });
    });

    test('opens a stop only its network has without leaving the region', async ({ page }) => {
        await openIdzkTrain(page);

        await page.getByRole('button', { name: /Kunovice/ }).first().click();
        await expect(page).toHaveURL(/\/idzk\/stop\/P500/);
        await expect(page.getByTestId('departure-item-idzk-r18')).toBeVisible({ timeout: 15000 });

        await page.getByTestId('detail-panel-close').click();
        await expect(page).toHaveURL(/:\d+\/brno(\?|$)/);
    });

    test('keeps the region through a reload', async ({ page }) => {
        await openIdzkTrain(page);
        await page.reload();
        await expect(page.getByText('Kunovice').first()).toBeVisible({ timeout: 30000 });

        await page.getByTestId('detail-panel-close').click();
        await expect(page).toHaveURL(/:\d+\/brno(\?|$)/);
    });

    // The board opens by a link, whose region the last visit's must not replace on a reload.
    test('keeps the region a link opened through a reload', async ({ page }) => {
        await openIdzkTrain(page, 'prague');
        await page.reload();
        await expect(page.getByText('Kunovice').first()).toBeVisible({ timeout: 30000 });

        await page.getByTestId('detail-panel-close').click();
        await expect(page).toHaveURL(/:\d+\/brno(\?|$)/);
    });

    test('opens its line\'s alert among its own network\'s', async ({ page }) => {
        const alert = (guid: string, title: string, line: string) =>
            ({ guid, title, type: 'incident', description: title, valid_from: at(-60), valid_to: at(60), link: '', lines: [line] });
        await page.route('**/api/brno/alerts*', route => route.fulfill(json({ alerts: [alert('b1', 'Výluka v Brně', 'S5')] })));
        await page.route('**/api/idzk/alerts*', route => route.fulfill(json({ alerts: [alert('z1', 'Výluka v Kunovicích', 'R18')] })));
        await openIdzkTrain(page);

        await page.getByRole('button', { name: /Výluka v Kunovicích/ }).click();
        await page.getByRole('button', { name: /Show full|Zobrazit cel|Zobraziť cel/i }).click();
        const alerts = page.getByTestId('alerts-modal-content');
        await expect(alerts.getByText('Výluka v Kunovicích').first()).toBeVisible();
        await expect(alerts.getByText('Výluka v Brně')).toHaveCount(0);
    });

    test('opened by a link from outside selects its network', async ({ page }) => {
        await openIdzkTrain(page);
        const visitor = await page.context().newPage();
        await visitor.goto('/idzk/stop/P500');
        await visitor.getByTestId('detail-panel-close').click({ timeout: 30000 });
        await expect(visitor).toHaveURL(/:\d+\/idzk(\?|$)/);
    });
});
