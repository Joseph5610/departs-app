import { test as base, type BrowserContext } from '@playwright/test';

import { E2E_BUILD } from './staticData';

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

/** No stops shared by networks, which the app waits for before drawing a second one; `mockPlaces` sets a spec's own. */
async function mockNoPlaces(context: BrowserContext): Promise<void> {
    const json = (body: unknown) => ({ headers: { 'Access-Control-Allow-Origin': '*' }, contentType: 'application/json', body: JSON.stringify(body) });
    await context.route(/\/places\/current\.json(\?|$)/, route => route.fulfill(json({ build: E2E_BUILD })));
    await context.route(new RegExp(`/places/${E2E_BUILD}/places\\.json$`), route => route.fulfill(json({ version: 1, links: [] })));
}

const mockOutside = async (context: BrowserContext): Promise<void> => {
    await mockBasemap(context);
    await mockNoPlaces(context);
};

/**
 * The `test` every spec uses: the basemap and the networks' shared stops are served locally in every context, a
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
