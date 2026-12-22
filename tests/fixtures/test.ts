import { test as base, type BrowserContext } from '@playwright/test';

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

/**
 * The `test` every spec uses: the basemap is served locally in every context, a spec's own ones too, so none
 * depends on the map provider or on drawing its tiles.
 */
export const test = base.extend<{ basemap: void }, { basemapInOwnContexts: void }>({
    basemap: [async ({ context }, use) => {
        await mockBasemap(context);
        await use();
    }, { auto: true }],
    basemapInOwnContexts: [async ({ browser }, use) => {
        const newContext = browser.newContext.bind(browser);
        browser.newContext = async options => {
            const context = await newContext(options);
            await mockBasemap(context);
            return context;
        };
        await use();
        browser.newContext = newContext;
    }, { auto: true, scope: 'worker' }],
});
