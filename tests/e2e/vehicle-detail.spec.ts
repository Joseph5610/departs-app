import { test, expect } from '../fixtures/test';
import { hlavniNadrazi, mockStops, STOPS_FILE_URL } from '../fixtures/stops';
import { MapPage } from '../page-objects/MapPage';

test.describe('Vehicle Detail & Timeline Tests', () => {
    test('should load vehicle details and stop timeline from departure board', async ({ page }) => {
        const mapPage = new MapPage(page);

        // Mock stops and departures
        await mockStops(page, hlavniNadrazi());

        await page.route('**/api/*/departures*', async route => {
            await route.fulfill({
                status: 200,
                contentType: 'application/json',
                body: JSON.stringify({
                    departures: [
                        {
                            tripId: 'trip-1',
                            vehicleId: 'veh-1',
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

        // Mock vehicle detail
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
                    is_wheelchair_accessible: true,
                    is_air_conditioned: true,
                    stop_times: {
                        features: [
                            {
                                type: 'Feature',
                                geometry: { type: 'Point', coordinates: [14.4332, 50.0831] },
                                properties: {
                                    stop_id: 'U1111Z1P',
                                    stop_name: 'Hlavní nádraží',
                                    stop_sequence: 1,
                                    arrival_time: new Date(Date.now() + 60000).toISOString(),
                                    departure_time: new Date(Date.now() + 120000).toISOString()
                                }
                            },
                            {
                                type: 'Feature',
                                geometry: { type: 'Point', coordinates: [14.4342, 50.0911] },
                                properties: {
                                    stop_id: 'U2222',
                                    stop_name: 'Florenc',
                                    stop_sequence: 2,
                                    arrival_time: new Date(Date.now() + 180000).toISOString(),
                                    departure_time: new Date(Date.now() + 240000).toISOString()
                                }
                            }
                        ]
                    }
                })
            });
        });

        // Wait for the stops API response
        const stopsResponsePromise = page.waitForResponse(
            response => STOPS_FILE_URL.test(response.url()) && response.status() === 200,
            { timeout: 30000 }
        );

        // Go directly to the stop by URL parameter to skip search
        await page.goto('/prague/stop/U1111Z1P');
        
        await stopsResponsePromise;
        await expect(mapPage.detailPanel).toBeVisible();

        // Check if group is visible (Line C, Letňany)
        const departureItem = page.getByTestId('departure-item-trip-1');
        await expect(departureItem).toBeVisible();

        // Click departure item to open vehicle detail
        const vehicleDetailResponsePromise = page.waitForResponse(
            response => response.url().match(/\/api\/.*\/vehicle-detail/) !== null && response.status() === 200,
            { timeout: 15000 }
        );
        await departureItem.click();
        await vehicleDetailResponsePromise;

        // Check if Vehicle Detail is open (look for the line badge C and destination Letňany)
        await expect(page.getByTestId('vehicle-headsign')).toHaveText('Letňany', { timeout: 10000 });

        // StopTimeline should render the stops (scoped to panel to avoid alert duplicates)
        await expect(mapPage.detailPanel.getByText('Florenc', { exact: true })).toBeVisible();
    });

    test('names each stop\'s zone under it and starts the line\'s colour at the stop the vehicle is at', async ({ page }) => {
        await page.addInitScript(() => localStorage.setItem('departs-preferences', JSON.stringify({ state: { hasSeenWelcome: true, selectedCity: 'prague' }, version: 0 })));
        await mockStops(page, hlavniNadrazi());
        const zones = ['P', 'P', 'B', 'B', '1'];
        const clock = (minutes: number) => new Date(Date.now() + minutes * 60_000).toLocaleTimeString('en-GB', { timeZone: 'Europe/Prague' });
        await page.route('**/api/*/vehicles*', route => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ type: 'FeatureCollection', features: [], status: 'ok' }) }));
        await page.route('**/api/*/vehicle-detail*', route => route.fulfill({
            status: 200,
            contentType: 'application/json',
            body: JSON.stringify({
                gtfs_trip_id: 'trip-1', vehicle_id: 'veh-1', route_short_name: '369', route_type: 'bus', trip_headsign: 'Stop 5', delay: 120, is_static_fallback: false,
                state_position: 'at_stop', last_stop_sequence: 2, bearing: 0, geometry: { type: 'Point', coordinates: [14.44, 50.09] },
                stop_times: { features: zones.map((zone_id, i) => ({
                    type: 'Feature', geometry: { type: 'Point', coordinates: [14.43 + i / 100, 50.09] },
                    properties: { stop_id: `S${i + 1}`, stop_name: `Stop ${i + 1}`, stop_sequence: i + 1, zone_id, arrival_time: clock(i * 5 - 5), departure_time: clock(i * 5 - 5) },
                })) },
            }),
        }));
        await page.goto('/prague/trip/trip-1/veh-1');

        const zoneLines = page.getByTestId('stop-zones');
        const pastStops = page.getByRole('button', { name: /past stop/ });
        const expectRailAtStop = async () => {
            const middleOf = async (name: string) => { const box = (await page.getByRole('button', { name: new RegExp(`${name}$`) }).locator('xpath=ancestor::div[contains(@class, "group")][1]').boundingBox())!; return box.y + box.height / 2; };
            await expect.poll(async () => Math.abs((await page.getByTestId('timeline-rail').boundingBox())!.y - await middleOf('Stop 2'))).toBeLessThan(2);
            const passed = (await page.getByTestId('timeline-rail-passed').boundingBox())!;
            expect(Math.abs(passed.y + passed.height - await middleOf('Stop 2'))).toBeLessThan(2);
        };
        await expect(zoneLines).toHaveText(['Zone P', 'Zone B', 'Zone B', 'Zone 1'], { timeout: 30000 });
        await expectRailAtStop();

        await pastStops.click();
        await expect(page.getByRole('button', { name: /Stop 1$/ })).toBeVisible();
        await expect(zoneLines).toHaveCount(5);
        await expectRailAtStop();
    });

    test('says that a trip is not in the timetable even when the vehicle reports no stops', async ({ page }) => {
        await page.addInitScript(() => localStorage.setItem('departs-preferences', JSON.stringify({ state: { hasSeenWelcome: true, selectedCity: 'prague' }, version: 0 })));
        await mockStops(page, hlavniNadrazi());
        await page.route('**/api/*/vehicles*', route => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ type: 'FeatureCollection', features: [], status: 'ok' }) }));
        await page.route('**/api/*/vehicle-detail*', route => route.fulfill({
            status: 200,
            contentType: 'application/json',
            body: JSON.stringify({
                gtfs_trip_id: 'trip-1', vehicle_id: 'veh-1', route_short_name: '81', route_type: 'bus', trip_headsign: 'Last', delay: 60, is_static_fallback: false,
                state_position: 'on_track', bearing: 0, geometry: { type: 'Point', coordinates: [14.44, 50.09] },
                stop_times: { features: [] },
            }),
        }));
        await page.goto('/prague/trip/trip-1/veh-1');

        await expect(page.getByText('We could not find this trip in the timetable')).toBeVisible({ timeout: 30000 });
    });

    // A long name wraps, so its row is taller.
    test('runs the line from the first stop\'s dot to the last one\'s, however tall their rows are', async ({ page }) => {
        await page.addInitScript(() => localStorage.setItem('departs-preferences', JSON.stringify({ state: { hasSeenWelcome: true, selectedCity: 'prague' }, version: 0 })));
        await mockStops(page, hlavniNadrazi());
        const clock = (minutes: number) => new Date(Date.now() + minutes * 60_000).toLocaleTimeString('en-GB', { timeZone: 'Europe/Prague' });
        const stops = [
            { stop_name: 'Passed', zone_id: 'B' },
            { stop_name: 'First with a name long enough to wrap onto a second line of the panel, crossroads', zone_id: 'B' },
            { stop_name: 'Middle', zone_id: undefined },
            { stop_name: 'Last with a name long enough to wrap onto a second line of the panel, bus station', zone_id: 'B' },
        ];
        await page.route('**/api/*/vehicles*', route => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ type: 'FeatureCollection', features: [], status: 'ok' }) }));
        await page.route('**/api/*/vehicle-detail*', route => route.fulfill({
            status: 200,
            contentType: 'application/json',
            body: JSON.stringify({
                gtfs_trip_id: 'trip-1', vehicle_id: 'veh-1', route_short_name: '369', route_type: 'bus', trip_headsign: 'Last', delay: 0, is_static_fallback: false,
                state_position: 'at_stop', last_stop_sequence: 2, bearing: 0, geometry: { type: 'Point', coordinates: [14.44, 50.09] },
                stop_times: { features: stops.map((stop, i) => ({
                    type: 'Feature', geometry: { type: 'Point', coordinates: [14.43 + i / 100, 50.09] },
                    properties: { ...stop, stop_id: `S${i + 1}`, stop_sequence: i + 1, arrival_time: clock(i * 5 - 5), departure_time: clock(i * 5 - 5) },
                })) },
            }),
        }));
        await page.goto('/prague/trip/trip-1/veh-1');

        const rowOf = async (name: string) => (await page.getByRole('button', { name: new RegExp(name) }).first().locator('xpath=ancestor::div[contains(@class, "group")][1]').boundingBox())!;
        await expect(page.getByTestId('stop-zones')).toHaveCount(3, { timeout: 30000 });
        const [first, last] = [await rowOf('First with'), await rowOf('Last with')];
        expect(first.height).toBeGreaterThan(60);
        const rail = (await page.getByTestId('timeline-rail').boundingBox())!;
        expect(Math.abs(rail.y - (first.y + first.height / 2))).toBeLessThan(2);
        expect(Math.abs(rail.y + rail.height - (last.y + last.height / 2))).toBeLessThan(2);
    });

    for (const [trip, zones] of [['with zones', [undefined, 'B', undefined, 'B']], ['without zones', []]] as const) {
        test(`keeps every row of a delayed trip ${trip} the same height, passed or ahead`, async ({ page }) => {
            await page.addInitScript(() => localStorage.setItem('departs-preferences', JSON.stringify({ state: { hasSeenWelcome: true, selectedCity: 'prague' }, version: 0 })));
            await mockStops(page, hlavniNadrazi());
            const clock = (minutes: number) => new Date(Date.now() + minutes * 60_000).toLocaleTimeString('en-GB', { timeZone: 'Europe/Prague' });
            await page.route('**/api/*/vehicles*', route => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ type: 'FeatureCollection', features: [], status: 'ok' }) }));
            await page.route('**/api/*/vehicle-detail*', route => route.fulfill({
                status: 200,
                contentType: 'application/json',
                body: JSON.stringify({
                    gtfs_trip_id: 'trip-1', vehicle_id: 'veh-1', route_short_name: '369', route_type: 'bus', trip_headsign: 'Stop 4', delay: 120, is_static_fallback: false,
                    state_position: 'on_track', last_stop_sequence: 2, bearing: 0, geometry: { type: 'Point', coordinates: [14.44, 50.09] },
                    stop_times: { features: [0, 1, 2, 3].map(i => ({
                        type: 'Feature', geometry: { type: 'Point', coordinates: [14.43 + i / 100, 50.09] },
                        properties: { stop_id: `S${i + 1}`, stop_name: `Stop ${i + 1}`, stop_sequence: i + 1, zone_id: zones[i], arrival_time: clock(i * 5 - 5), departure_time: clock(i * 5 - 5) },
                    })) },
                }),
            }));
            await page.goto('/prague/trip/trip-1/veh-1');
            await page.getByRole('button', { name: /past stop/ }).click({ timeout: 30000 });

            const names = page.getByRole('button', { name: /Stop \d$/ });
            await expect(names).toHaveCount(4);
            await expect(page.locator('.line-through')).not.toHaveCount(0);
            const heights = await names.evaluateAll(all => all.map(name => (name.closest('.group') as HTMLElement).offsetHeight));
            expect(new Set(heights).size).toBe(1);
        });
    }
});
