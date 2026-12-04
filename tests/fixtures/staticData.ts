import type { Page } from '@playwright/test';

/** The build every static dataset is published as in the tests, so data files are served under `<dataset>/e2e/`. */
export const E2E_BUILD = 'e2e';

/** Names `E2E_BUILD` in every dataset's `current.json` on the static data CDN. */
export async function mockDataBuilds(page: Page): Promise<void> {
    await page.route(/\/current\.json(\?|$)/, route => route.fulfill({
        headers: { 'Access-Control-Allow-Origin': '*' },
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ build: E2E_BUILD }),
    }));
}
