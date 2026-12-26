import type { Page } from '@playwright/test';
import { E2E_BUILD, mockDataBuilds } from './staticData';

/** Hlavní nádraží, where the indoor fixture's plan lies. */
export const HLAVAK_CAMERA = { lat: 50.0833, lng: 14.4352 };

const STATION = 'U142S1';

const room = (level: number, offset: number) => ({
    type: 'Feature',
    geometry: {
        type: 'Polygon',
        coordinates: [[[14.4350 + offset, 50.0831], [14.4356 + offset, 50.0831], [14.4356 + offset, 50.0835], [14.4350 + offset, 50.0835], [14.4350 + offset, 50.0831]]],
    },
    properties: { k: 'corridor', lv: [level] },
});

/** Serves a floor plan of Hlavní nádraží on `levels` (0 and -1 by default) as `indoor/` on the static data CDN. */
export async function mockIndoor(page: Page, levels: number[] = [-1, 0]): Promise<void> {
    await mockDataBuilds(page);
    await page.route(new RegExp(`/indoor/${E2E_BUILD}/index\\.json$`), route => route.fulfill({
        json: { version: 4, stations: { [STATION]: { name: 'Hlavní nádraží', levels, bbox: [14.4350, 50.0831, 14.4358, 50.0835], v: 'fixture1' } } },
    }));
    await page.route(new RegExp(`/indoor/${E2E_BUILD}/${STATION}\\.json$`), route => route.fulfill({
        json: { type: 'FeatureCollection', features: [room(0, 0), room(-1, 0.0002)] },
    }));
}

/** Muzeum, the next station: its plan is on screen together with Hlavní nádraží's. */
export const MUZEUM_CAMERA = { lat: 50.0803, lng: 14.4322 };

/** Serves plans of two stations a phone's screen apart: Hlavní nádraží (floors -1 and 0) and Muzeum (-2 and 0). */
export async function mockIndoorNeighbours(page: Page): Promise<void> {
    await mockIndoor(page);
    const box = ({ lat, lng }: { lat: number; lng: number }) => [lng - 0.0015, lat - 0.001, lng + 0.0015, lat + 0.001];
    await page.route(new RegExp(`/indoor/${E2E_BUILD}/index\\.json$`), route => route.fulfill({
        json: { version: 4, stations: {
            [STATION]: { name: 'Hlavní nádraží', levels: [-1, 0], bbox: box(HLAVAK_CAMERA), v: 'fixture1' },
            'U400-1': { name: 'Muzeum', levels: [-2, 0], bbox: box(MUZEUM_CAMERA), v: 'fixture2' },
        } },
    }));
    await page.route(new RegExp(`/indoor/${E2E_BUILD}/U400-1\\.json$`), route => route.fulfill({
        json: { type: 'FeatureCollection', features: [room(0, -0.003), room(-2, -0.003)] },
    }));
}

/** Drags the map so that the middle moves `fraction` of the way from Hlavní nádraží to Muzeum (negative goes back), at zoom 17. */
export async function dragTowardsMuzeum(page: Page, fraction: number): Promise<void> {
    const pxPerLng = 512 * 2 ** 17 / 360;
    const dx = (HLAVAK_CAMERA.lng - MUZEUM_CAMERA.lng) * pxPerLng * fraction;
    const dy = -(HLAVAK_CAMERA.lat - MUZEUM_CAMERA.lat) * pxPerLng / Math.cos(HLAVAK_CAMERA.lat * Math.PI / 180) * fraction;
    const box = (await page.locator('.maplibregl-canvas').boundingBox())!;
    const [x, y] = [box.x + box.width / 2 - dx / 2, box.y + box.height / 2 - dy / 2];
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + dx, y + dy, { steps: 10 });
    // Held still before letting go, so the map does not glide on.
    await page.waitForTimeout(300);
    await page.mouse.up();
    await page.waitForTimeout(700);
}

/** Opens the map at `zoom` over Hlavní nádraží, as if the user had left it there. */
export async function openMapAt(page: Page, zoom: number): Promise<void> {
    await page.addInitScript(({ lat, lng, zoom }) => {
        window.localStorage.setItem('departs-last-view', JSON.stringify({ state: { savedCamera: { lat, lng, zoom }, savedCameraAt: Date.now() }, version: 1 }));
    }, { ...HLAVAK_CAMERA, zoom });
}
