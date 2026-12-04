import { test, expect, type Page } from '@playwright/test';
import { mockCityStops, mockCoverage } from '../fixtures/stops';

/** Uherské Hradiště, where IDS JMK and IDZK trains stop at one platform. */
const PLATFORM: [number, number] = [17.4672, 49.0700];
const BRNO_STATION = 'U31027';
const IDZK_STATION = 'STCZ36575';

const at = (minutes: number) => new Date(Date.now() + minutes * 60_000).toISOString();
const train = (tripId: string, line: string, headsign: string, minutes: number) =>
    ({ tripId, line, headsign, type: 'train', directionId: '0', isCanceled: false, scheduled: at(minutes), timestamp: at(minutes), delay: 0 });

const BRNO_DEPARTURES = [train('brno-s5', 'S5', 'Staré Město u Uherského Hradiště', 5)];
const IDZK_DEPARTURES = [
    // The same train as Brno's S5, spelled IDZK's way: shown once.
    train('idzk-s5', 'S5', 'St. Město u U.H.', 5),
    train('idzk-r18', 'R18', 'Praha hl. n.', 9),
];

const openSharedBoard = async (page: Page) => {
    await page.addInitScript(() => {
        window.localStorage.setItem('departs-preferences', JSON.stringify({ state: { hasSeenWelcome: true, selectedCity: 'brno' }, version: 0 }));
    });
    await mockCityStops(page, 'brno', {
        stations: [{ id: BRNO_STATION, name: 'Uherské Hradiště', pos: PLATFORM }],
        platforms: [{ id: `${BRNO_STATION}Z1`, station: BRNO_STATION, pos: PLATFORM, code: '1', routes: ['brno-s5'] }],
        routes: { 'brno-s5': { name: 'S5', type: 'train', route_color: '#C1193A' } },
    });
    await mockCityStops(page, 'idzk', {
        stations: [{ id: IDZK_STATION, name: 'Uherské Hradiště', pos: PLATFORM }],
        platforms: [{ id: 'VLAK-CZ36575', station: IDZK_STATION, pos: PLATFORM, routes: ['VLAK-LK7205', 'VLAK-LK18'] }],
        routes: {
            'VLAK-LK7205': { name: 'S5', type: 'train', route_color: '#65BC44' },
            'VLAK-LK18': { name: 'R18', type: 'train', route_color: '#145651' },
        },
    });
    await mockCoverage(page, 'brno', PLATFORM);
    await mockCoverage(page, 'idzk', PLATFORM);
    await page.route('**/api/brno/departures*', route => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ departures: BRNO_DEPARTURES }) }));
    await page.route('**/api/idzk/departures*', route => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ departures: IDZK_DEPARTURES }) }));
    await page.route('**/api/*/vehicles*', route => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ type: 'FeatureCollection', features: [] }) }));
    await page.goto(`/brno/stop/${BRNO_STATION}?beta=idzk`);
};

test.describe('A stop two networks share', () => {
    test('shows both networks\' departures on one board, a train both list once and every row naming its network', async ({ page }) => {
        await openSharedBoard(page);

        await expect(page.getByTestId('departure-item-idzk-r18')).toBeVisible({ timeout: 30000 });
        await expect(page.getByTestId('departure-item-brno-s5')).toBeVisible();
        await expect(page.getByTestId('departure-item-idzk-s5')).toHaveCount(0);
        await expect(page.getByTestId('departure-item-idzk-r18')).toContainText('IDZK');
        await expect(page.getByTestId('departure-item-brno-s5')).toContainText('IDS JMK');
    });

    test('filters the board to one network and back', async ({ page }) => {
        await openSharedBoard(page);
        await expect(page.getByTestId('departure-item-idzk-r18')).toBeVisible({ timeout: 30000 });

        await page.getByTestId('filter-network-idzk').click();
        await expect(page.getByTestId('departure-item-brno-s5')).toHaveCount(0);
        await expect(page.getByTestId('departure-item-idzk-r18')).toBeVisible();

        await page.getByTestId('filter-network-brno').click();
        await expect(page.getByTestId('departure-item-idzk-r18')).toHaveCount(0);
        await expect(page.getByTestId('departure-item-brno-s5')).toBeVisible();

        await page.getByTestId('filter-network-brno').click();
        await expect(page.getByTestId('departure-item-idzk-r18')).toBeVisible();
    });

    test('filters by a neighbour\'s line through its own chip', async ({ page }) => {
        await openSharedBoard(page);
        await expect(page.getByTestId('departure-item-brno-s5')).toBeVisible({ timeout: 30000 });

        await page.getByTestId('line-chip-idzk:R18').click();
        await expect(page.getByTestId('departure-item-brno-s5')).toHaveCount(0);
        await expect(page.getByTestId('departure-item-idzk-r18')).toBeVisible();

        await page.getByTestId('line-chip-idzk:R18').click();
        await expect(page.getByTestId('departure-item-brno-s5')).toBeVisible();
    });

    test('opens a neighbour\'s departure as a trip of its own network', async ({ page }) => {
        await openSharedBoard(page);

        await page.getByTestId('departure-item-idzk-r18').click();
        await expect(page).toHaveURL(/\/idzk\/trip\/idzk-r18/, { timeout: 15000 });
    });
});

/** Brankovice,křiž.: IDZK codes its two platforms; IDS JMK's poles on the same spots carry only a direction. */
const EAST: [number, number] = [17.1330, 49.1530];
const WEST: [number, number] = [17.1320, 49.1528];

const openBrankovice = async (page: Page, city: 'brno' | 'idzk') => {
    await page.addInitScript((selected) => {
        window.localStorage.setItem('departs-preferences', JSON.stringify({ state: { hasSeenWelcome: true, selectedCity: selected }, version: 0 }));
    }, city);
    await mockCityStops(page, 'brno', {
        stations: [{ id: 'U3001', name: 'Brankovice, křižovatka', pos: EAST }],
        platforms: [
            { id: 'U3001Z1', station: 'U3001', pos: EAST, direction: 'Brankovice, železniční stanice', routes: ['brno-651'] },
            { id: 'U3001Z2', station: 'U3001', pos: WEST, direction: 'Malínky', routes: ['brno-651'] },
        ],
        routes: { 'brno-651': { name: '651', type: 'bus', route_color: '#8CFF8C' } },
    });
    await mockCityStops(page, 'idzk', {
        stations: [{ id: 'ST3001', name: 'Brankovice,křiž.', pos: EAST }],
        platforms: [
            { id: 'P1', station: 'ST3001', pos: EAST, code: '1', routes: ['idzk-995'] },
            { id: 'P2', station: 'ST3001', pos: WEST, code: '2', routes: ['idzk-995'] },
        ],
        routes: { 'idzk-995': { name: '995', type: 'bus', route_color: '#ED1C24' } },
    });
    await mockCoverage(page, 'brno', EAST);
    await mockCoverage(page, 'idzk', EAST);
    const bus = (tripId: string, line: string, headsign: string, minutes: number, platformStopId: string, stopId: string) =>
        ({ tripId, line, headsign, type: 'bus', directionId: '0', isCanceled: false, scheduled: at(minutes), timestamp: at(minutes), delay: 0, stopId, platformStopId });
    await page.route('**/api/brno/departures*', route => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ departures: [bus('brno-651', '651', 'Nesovice, železniční stanice', 4, 'U3001Z1', 'U3001')] }) }));
    await page.route('**/api/idzk/departures*', route => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ departures: [bus('idzk-995', '995', 'Zlín,aut.nádr.', 6, 'P1', 'ST3001')] }) }));
    await page.route('**/api/*/vehicles*', route => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ type: 'FeatureCollection', features: [] }) }));
    await page.goto(city === 'brno' ? '/brno/stop/U3001?beta=idzk' : '/idzk/stop/ST3001?beta=idzk');
};

test.describe('A stop two networks number apart', () => {
    for (const city of ['brno', 'idzk'] as const) {
        test(`lists both networks' departures under the platform they share, opened in ${city}`, async ({ page }) => {
            await openBrankovice(page, city);

            const section = page.locator('section').filter({ has: page.getByText('Platform 1', { exact: true }) });
            await expect(section.getByTestId('departure-item-brno-651')).toBeVisible({ timeout: 30000 });
            await expect(section.getByTestId('departure-item-idzk-995')).toBeVisible();
        });
    }
});
