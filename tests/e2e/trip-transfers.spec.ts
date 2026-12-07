import { test, expect, type Page } from '@playwright/test';
import { hlavniNadrazi, mockStops } from '../fixtures/stops';
import { MapPage } from '../page-objects/MapPage';

/** `HH:MM:SS` in Prague, `offsetMin` from now. */
const pragueTime = (offsetMin: number) => new Date(Date.now() + offsetMin * 60_000).toLocaleTimeString('en-GB', { timeZone: 'Europe/Prague', hour12: false });

const connection = (tripId: string, line: string, headsign: string, departsInMin: number) => ({
    trip_id: tripId, line, type: 'bus', headsign, departure_time: pragueTime(departsInMin), delay: null, max_wait_s: 180, min_transfer_s: 60,
});

const stops = [
    { name: 'Filipova', inMin: -10, connections: [connection('past-1', '149', 'Dejvická', -9)] },
    { name: 'Svratecká', inMin: -1 },
    // Arrives 4 min late at +7: the 131 at +6 must hold 2 min, the 225 at +4 would hold 4 min, past its 3.
    { name: 'Jundrovská', inMin: 3, connections: [connection('on-1', '131', 'Bořislavka', 6), connection('on-2', '225', 'Velká Ohrada', 4)] },
    { name: 'Konečná', inMin: 12 },
];

async function openTrip(page: Page, { isStatic }: { isStatic: boolean }) {
    await mockStops(page, hlavniNadrazi());
    const detail = {
        gtfs_trip_id: 'trip-1', vehicle_id: 'veh-1', route_short_name: '101', route_type: 'bus', trip_headsign: 'Konečná',
        route_color: '1E90FF', delay: isStatic ? 0 : 240, last_stop_sequence: 2, is_static_fallback: isStatic,
        geometry: { type: 'Point', coordinates: [14.4332, 50.0831] },
        stop_times: {
            features: stops.map((s, i) => ({
                type: 'Feature', geometry: { type: 'Point', coordinates: [14.43 + i * 0.002, 50.08] },
                properties: { stop_id: `S${i}`, stop_name: s.name, stop_sequence: i + 1, arrival_time: pragueTime(s.inMin), departure_time: pragueTime(s.inMin), connections: s.connections },
            })),
        },
    };
    await page.route('**/api/*/vehicles*', route => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ type: 'FeatureCollection', features: [] }) }));
    await page.route('**/api/*/vehicle-detail*', route => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(detail) }));
    await page.goto('/prague/trip/trip-1/veh-1');
}

test.describe('Trip transfers', () => {
    test('weighs upcoming transfers against the live delay', async ({ page }) => {
        const panel = new MapPage(page).detailPanel;
        await openTrip(page, { isStatic: false });

        await expect(panel.getByText('waits ~2 min for you')).toBeVisible();
        await expect(panel.getByText('May not wait')).toBeVisible();
    });

    test('keeps a timetable-only trip on the timetable', async ({ page }) => {
        const panel = new MapPage(page).detailPanel;
        await openTrip(page, { isStatic: true });

        await expect(panel.getByText('Dejvická')).toBeVisible();
        await panel.getByRole('button', { name: /Transfers.*131/ }).click();
        await expect(panel.getByText('Bořislavka')).toBeVisible();
        await expect(panel.getByText('waits up to 3 min')).toHaveCount(3);
        await expect(panel.getByText(/for you|May not wait/)).toHaveCount(0);
    });
});
