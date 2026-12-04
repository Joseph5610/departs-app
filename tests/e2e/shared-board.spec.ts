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

    test('opens a neighbour\'s departure as a trip of its own network', async ({ page }) => {
        await openSharedBoard(page);

        await page.getByTestId('departure-item-idzk-r18').click();
        await expect(page).toHaveURL(/\/idzk\/trip\/idzk-r18/, { timeout: 15000 });
    });
});
