import { test as base, type BrowserContext } from '@playwright/test';

import { SITE } from '../../shared/site';
import { E2E_BUILD } from './staticData';
import { hlavniNadrazi } from './stops';

export { expect } from '@playwright/test';
export type { Browser, BrowserContext, Page } from '@playwright/test';

const MAP_HOST = 'https://basemaps.cartocdn.com';

/** An empty basemap: the app draws its own layers over it. */
const MAP_STYLE = {
    version: 8,
    glyphs: `${MAP_HOST}/fonts/{fontstack}/{range}.pbf`,
    sources: {},
    layers: [{ id: 'background', type: 'background', paint: { 'background-color': '#888888' } }],
};

async function mockBasemap(context: BrowserContext): Promise<void> {
    await context.route(`${MAP_HOST}/**`, route => route.fulfill({
        headers: { 'Access-Control-Allow-Origin': '*' },
        ...(new URL(route.request().url()).pathname.endsWith('/style.json')
            ? { contentType: 'application/json', body: JSON.stringify(MAP_STYLE) }
            // An empty glyph range is a valid one.
            : { contentType: 'application/x-protobuf', body: '' }),
    }));
}

const json = (body: unknown) => ({ headers: { 'Access-Control-Allow-Origin': '*' }, contentType: 'application/json', body: JSON.stringify(body) });

/**
 * Every network as one small build with a single station, no stops shared by networks and no vehicles. A real
 * network's thousands of stops and vehicles take a CI runner most of a test to draw. A spec's own `page.route` wins.
 */
async function mockNetworks(context: BrowserContext): Promise<void> {
    const { stations, platforms, routes } = hlavniNadrazi();
    const files: Record<string, unknown> = {
        'current.json': { build: E2E_BUILD },
        'stops.json': { version: 1, stations, platforms, entrances: [] },
        'routes.json': routes,
        'places.json': { version: 1, links: [] },
    };
    await context.route(`${SITE.STATIC_DATA_URL}/**`, route => {
        const file = files[new URL(route.request().url()).pathname.split('/').pop() ?? ''];
        return route.fulfill(file ? json(file) : { headers: { 'Access-Control-Allow-Origin': '*' }, status: 404 });
    });
    await context.route('**/api/*/vehicles*', route => route.fulfill(json({ type: 'FeatureCollection', features: [], status: 'ok' })));
}

const mockOutside = async (context: BrowserContext): Promise<void> => {
    await mockBasemap(context);
    await mockNetworks(context);
};

/**
 * The `test` every spec uses: the basemap and the networks' data are served locally in every context, a
 * spec's own ones too, so none depends on the map provider, on drawing its tiles or on the static data host.
 */
export const test = base.extend<{ basemap: void }, { basemapInOwnContexts: void }>({
    basemap: [async ({ context }, use) => {
        await mockOutside(context);
        await use();
    }, { auto: true }],
    basemapInOwnContexts: [async ({ browser }, use) => {
        const newContext = browser.newContext.bind(browser);
        browser.newContext = async options => {
            const context = await newContext(options);
            await mockOutside(context);
            return context;
        };
        await use();
        browser.newContext = newContext;
    }, { auto: true, scope: 'worker' }],
});
