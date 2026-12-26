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

    test('names the zone only where it changes and starts the line\'s colour at the stop the vehicle is at', async ({ page }) => {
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

        const headings = page.getByTestId('zone-heading');
        const pastStops = page.getByRole('button', { name: /past stop/ });
        const expectRailAtStop = async () => {
            const middleOf = async (name: string) => { const box = (await page.getByRole('button', { name: new RegExp(`${name}$`) }).boundingBox())!; return box.y + box.height / 2; };
            await expect.poll(async () => Math.abs((await page.getByTestId('timeline-rail').boundingBox())!.y - await middleOf('Stop 2'))).toBeLessThan(2);
            const passed = (await page.getByTestId('timeline-rail-passed').boundingBox())!;
            expect(Math.abs(passed.y + passed.height - await middleOf('Stop 2'))).toBeLessThan(2);
        };
        await expect(headings).toHaveText([/Zone\s*P$/, /Zone\s*B$/, /Zone\s*1$/], { timeout: 30000 });
        await expectRailAtStop();

        // The stops ahead go on in the zone the passed ones end in, so it is named once above them all.
        await pastStops.click();
        await expect(page.getByRole('button', { name: /Stop 1$/ })).toBeVisible();
        await expect(headings).toHaveCount(3);
        await expectRailAtStop();
    });
});
