import { test, expect, type Page } from '../fixtures/test';
import { mockCityStops, mockCoverage, mockPlaces } from '../fixtures/stops';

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

const openSharedBoard = async (page: Page, idzkDepartures = IDZK_DEPARTURES) => {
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
    await mockPlaces(page, { networks: ['brno', 'idzk'], stations: [[BRNO_STATION, IDZK_STATION]], platforms: [[`${BRNO_STATION}Z1`, 'VLAK-CZ36575']], lines: [['train', 'S5', 'S5']] });
    await mockCoverage(page, 'brno', PLATFORM);
    await mockCoverage(page, 'idzk', PLATFORM);
    await page.route('**/api/brno/departures*', route => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ departures: BRNO_DEPARTURES }) }));
    await page.route('**/api/idzk/departures*', route => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ departures: idzkDepartures }) }));
    await page.route('**/api/*/vehicles*', route => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ type: 'FeatureCollection', features: [] }) }));
    await page.goto(`/brno/stop/${BRNO_STATION}?beta=idzk`);
};

test.describe('A stop two networks share', () => {
    test('shows both networks\' departures on one board, a train both list once and every row naming the networks that list it', async ({ page }) => {
        await openSharedBoard(page);

        await expect(page.getByTestId('departure-item-idzk-r18')).toBeVisible({ timeout: 30000 });
        await expect(page.getByTestId('departure-item-brno-s5')).toBeVisible();
        await expect(page.getByTestId('departure-item-idzk-s5')).toHaveCount(0);
        await expect(page.getByTestId('departure-item-idzk-r18')).toContainText('IDZK');
        await expect(page.getByTestId('departure-item-brno-s5')).toContainText('IDS JMK');
        await expect(page.getByTestId('departure-item-brno-s5')).toContainText('IDZK');
        await expect(page.getByTestId('departure-item-idzk-r18')).not.toContainText('IDS JMK');
    });

    test('filters the board to one network and back', async ({ page }) => {
        await openSharedBoard(page);
        await expect(page.getByTestId('departure-item-idzk-r18')).toBeVisible({ timeout: 30000 });

        // Both networks list the S5, so it stays whichever is picked; the R18 is IDZK's alone.
        const pickNetwork = async (network: string) => {
            await page.getByTestId('filter-network').click();
            await page.getByTestId(`filter-network-${network}`).click();
        };
        await pickNetwork('idzk');
        await expect(page.getByTestId('departure-item-brno-s5')).toBeVisible();
        await expect(page.getByTestId('departure-item-idzk-r18')).toBeVisible();

        await pickNetwork('brno');
        await expect(page.getByTestId('filter-network')).toContainText('IDS JMK');
        await expect(page.getByTestId('departure-item-idzk-r18')).toHaveCount(0);
        await expect(page.getByTestId('departure-item-brno-s5')).toBeVisible();

        await pickNetwork('all');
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

    test('keeps a line both networks run under one chip and one badge, trips only the neighbour lists included', async ({ page }) => {
        await openSharedBoard(page, [...IDZK_DEPARTURES, train('idzk-s5-later', 'S5', 'Kunovice', 80)]);
        await expect(page.getByTestId('departure-item-idzk-s5-later')).toBeVisible({ timeout: 30000 });
        await expect(page.getByTestId('line-chip-idzk:S5')).toHaveCount(0);

        await page.getByTestId('line-chip-S5').click();
        await expect(page.getByTestId('departure-item-brno-s5')).toBeVisible();
        await expect(page.getByTestId('departure-item-idzk-s5-later')).toBeVisible();
        await expect(page.getByTestId('departure-item-idzk-r18')).toHaveCount(0);
    });

    test('names both networks under a line both run while the neighbour lists none of its trains', async ({ page }) => {
        await openSharedBoard(page, [train('idzk-r18', 'R18', 'Praha hl. n.', 9)]);
        await expect(page.getByTestId('departure-item-brno-s5')).toContainText('IDS JMK', { timeout: 30000 });
        await expect(page.getByTestId('departure-item-brno-s5')).toContainText('IDZK');
    });

    test('opens a neighbour\'s departure as a trip of its own network', async ({ page }) => {
        await openSharedBoard(page);

        await page.getByTestId('departure-item-idzk-r18').click();
        await expect(page).toHaveURL(/\/idzk\/trip\/idzk-r18/, { timeout: 15000 });
    });
});

const clock = (minutes: number) => new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Prague', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }).format(Date.now() + minutes * 60_000);
const call = (sequence: number, id: string, name: string, coordinates: [number, number], minutes: number, extra: object = {}) => ({
    type: 'Feature',
    geometry: { type: 'Point', coordinates },
    properties: { stop_id: id, stop_name: name, stop_sequence: sequence, arrival_time: clock(minutes), departure_time: clock(minutes), ...extra },
});
const STARE_MESTO: [number, number] = [17.4430, 49.0750];
const KUNOVICE: [number, number] = [17.4700, 49.0450];

/** Opens Brno's S5, which IDZK lists from a stop earlier, `idzkShift` minutes off Brno's timetable. */
const openPairedTrain = async (page: Page, idzkShift = 0) => {
    const detail = (tripId: string, headsign: string, stops: object[], extra: object = {}) => ({
        gtfs_trip_id: tripId, vehicle_id: null, route_short_name: 'S5', trip_headsign: headsign, route_type: 'train', route_color: 'C1193A',
        delay: null, is_static_fallback: true, state_position: 'unknown', last_stop_sequence: null, stop_times: { features: stops }, ...extra,
    });
    await page.route('**/api/brno/vehicle-detail*', route => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(detail('brno-s5', 'Staré Město u Uherského Hradiště', [
        call(1, `${BRNO_STATION}Z1`, 'Uherské Hradiště', PLATFORM, 5, { zone_id: '957' }),
        call(2, 'U9Z1', 'Staré Město', STARE_MESTO, 11, { zone_id: '957' }),
    ])) }));
    await page.route('**/api/idzk/vehicle-detail*', route => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(detail('idzk-s5', 'St. Město u U.H.', [
        call(1, 'P500', 'Kunovice', KUNOVICE, idzkShift),
        call(2, 'VLAK-CZ36575', 'Uherské Hradiště', PLATFORM, 5 + idzkShift),
        call(3, 'VLAK-9', 'St. Město u U.H.', STARE_MESTO, 11 + idzkShift),
    ], { delay: 120, has_trip_update: true })) }));
    await openSharedBoard(page);
    // IDZK's departures pair the train, so the tap waits for them.
    await expect(page.getByTestId('departure-item-idzk-r18')).toBeVisible({ timeout: 30000 });
    await page.getByTestId('departure-item-brno-s5').click();
    await expect(page).toHaveURL(/\/brno\/trip\/brno-s5/, { timeout: 15000 });
    await expect(page.getByText('957').first()).toBeVisible({ timeout: 15000 });
};

test.describe('A trip two networks list', () => {
    test('shows as one, with the other network\'s stops and delay', async ({ page }) => {
        await openPairedTrain(page);

        const panel = page.getByTestId('detail-panel');
        await expect(panel.getByRole('button', { name: /Kunovice/ })).toBeVisible({ timeout: 15000 });
        await expect(panel.getByText(/2 min/).first()).toBeVisible();
        await expect(panel.getByRole('button', { name: /Uherské Hradiště$/ })).toHaveCount(1);

        await page.getByRole('button', { name: /Kunovice/ }).first().click();
        await expect(page).toHaveURL(/\/idzk\/stop\/P500/);
    });

    // A line's next train an hour later calls at the same places.
    test('stays its own network\'s while the timetables disagree', async ({ page }) => {
        const asked = page.waitForResponse(/api\/idzk\/vehicle-detail/, { timeout: 45000 });
        await openPairedTrain(page, 60);
        await asked;

        await expect(page.getByRole('button', { name: /Staré Město/ }).first()).toBeVisible();
        await expect(page.getByText('Kunovice')).toHaveCount(0);
    });

    // IDZK's position of the train is minutes old and headed elsewhere, and its next train of the line runs nearer.
    test('opened from the map joins the one of the line\'s vehicles whose timetable agrees', async ({ page }) => {
        await openSharedBoard(page);
        const json = (body: object) => ({ status: 200, contentType: 'application/json', body: JSON.stringify(body) });
        const vehicle = (trip: string, id: string, coordinates: [number, number], bearing: number) => ({
            type: 'Feature', geometry: { type: 'Point', coordinates },
            properties: { gtfs_trip_id: trip, vehicle_id: id, route_short_name: 'S5', route_type: 'train', bearing, delay: 60, state_position: 'on_track' },
        });
        const detail = (trip: string, id: string, coordinates: [number, number], stops: object[]) => ({
            ...vehicle(trip, id, coordinates, 0).properties, geometry: { type: 'Point', coordinates }, trip_headsign: 'Staré Město', is_static_fallback: false, last_stop_sequence: null, stop_times: { features: stops },
        });
        const later = (minutes: number, zone_id: string) => [call(1, 'VLAK-CZ36575', 'Uherské Hradiště', PLATFORM, 5 + minutes, { zone_id }), call(2, 'VLAK-9', 'St. Město u U.H.', STARE_MESTO, 11 + minutes, { zone_id })];
        const NEARER: [number, number] = [PLATFORM[0], PLATFORM[1] + 0.002];
        const LAGGING: [number, number] = [PLATFORM[0], PLATFORM[1] + 0.02];
        await page.route('**/api/brno/vehicles*', route => route.fulfill(json({ type: 'FeatureCollection', features: [vehicle('brno-s5', 'b1', PLATFORM, 100)] })));
        await page.route('**/api/idzk/vehicles*', route => route.fulfill(json({ type: 'FeatureCollection', features: [vehicle('idzk-s5-later', 'z2', NEARER, 100), vehicle('idzk-s5', 'z1', LAGGING, 5)] })));
        await page.route('**/api/brno/vehicle-detail*', route => route.fulfill(json(detail('brno-s5', 'b1', PLATFORM, [
            call(1, `${BRNO_STATION}Z1`, 'Uherské Hradiště', PLATFORM, 5, { zone_id: '957' }), call(2, 'U9Z1', 'Staré Město', STARE_MESTO, 11, { zone_id: '957' }),
        ]))));
        await page.route('**/api/idzk/vehicle-detail*', route => route.fulfill(json(route.request().url().includes('idzk-s5-later')
            ? detail('idzk-s5-later', 'z2', NEARER, later(60, '11'))
            : detail('idzk-s5', 'z1', LAGGING, later(0, '22')))));
        await page.goto('/brno/trip/brno-s5/b1?beta=idzk');

        // One heading names the zones of both networks, as they change nowhere on the trip.
        const heading = page.getByTestId('zone-heading');
        await expect(heading).toHaveText(/IDS JMK\s*957\s*IDZK\s*22/, { timeout: 30000 });
        await expect(heading).toHaveCount(1);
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
    await mockPlaces(page, { networks: ['brno', 'idzk'], stations: [['U3001', 'ST3001']], platforms: [['U3001Z1', 'P1'], ['U3001Z2', 'P2']] });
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

/** Praha-Vršovice: PID and IDZK each draw the station as one platform, 31 m apart. */
const VRSOVICE_PID: [number, number] = [14.44731, 50.0646];
const VRSOVICE_IDZK: [number, number] = [14.4469, 50.06469];

/** Opens the platform in PID, with IDZK's stops counted as in the map view where `idzkCoverage` is. */
const openVrsovice = async (page: Page, idzkCoverage: [number, number]) => {
    await page.addInitScript(() => {
        window.localStorage.setItem('departs-preferences', JSON.stringify({ state: { hasSeenWelcome: true, selectedCity: 'prague' }, version: 0 }));
    });
    await mockCityStops(page, 'prague', {
        stations: [{ id: 'U463-301', name: 'Praha-Vršovice', pos: VRSOVICE_PID }],
        platforms: [{ id: 'U463Z301', station: 'U463-301', pos: VRSOVICE_PID, routes: ['pid-s9'] }],
        routes: { 'pid-s9': { name: 'S9', type: 'train', route_color: '#251E62' } },
    });
    await mockCityStops(page, 'idzk', {
        stations: [{ id: 'STCZ57276', name: 'Praha-Vršovice', pos: VRSOVICE_IDZK }],
        platforms: [{ id: 'VLAK-CZ57276', station: 'STCZ57276', pos: VRSOVICE_IDZK, routes: ['VLAK-LK18'] }],
        routes: { 'VLAK-LK18': { name: 'R18', type: 'train', route_color: '#145651' } },
    });
    await mockPlaces(page, { networks: ['prague', 'idzk'], stations: [['U463-301', 'STCZ57276']], platforms: [['U463Z301', 'VLAK-CZ57276']] });
    await mockCoverage(page, 'prague', VRSOVICE_PID);
    await mockCoverage(page, 'idzk', idzkCoverage);
    await page.route('**/api/prague/departures*', route => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ departures: [train('pid-s9', 'S9', 'Benešov u Prahy', 4)] }) }));
    await page.route('**/api/idzk/departures*', route => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ departures: [train('idzk-r18', 'R18', 'Luhačovice', 9)] }) }));
    await page.route('**/api/*/vehicles*', route => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ type: 'FeatureCollection', features: [] }) }));
    await page.goto('/prague/stop/U463Z301?beta=idzk');
};

test('A platform two networks draw apart opens one board with both networks\' trains', async ({ page }) => {
    await openVrsovice(page, VRSOVICE_IDZK);

    await expect(page.getByTestId('departure-item-pid-s9')).toBeVisible({ timeout: 30000 });
    await expect(page.getByTestId('departure-item-idzk-r18')).toBeVisible();
});

test('A shared board keeps the neighbour\'s trains while the map shows none of its stops', async ({ page }) => {
    await openVrsovice(page, PLATFORM);

    await expect(page.getByTestId('departure-item-pid-s9')).toBeVisible({ timeout: 30000 });
    await expect(page.getByTestId('departure-item-idzk-r18')).toBeVisible();
});
