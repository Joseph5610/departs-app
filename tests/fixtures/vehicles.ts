import type { Page } from '@playwright/test';

/**
 * Answers the map's fleet poll (`/api/vehicles?regions=…`) with `features` for the networks named in
 * `byNetwork` and an empty fleet for every other network asked.
 */
export const routeFleets = (page: Page, byNetwork: Record<string, unknown[]> = {}) =>
    page.route('**/api/vehicles?*', route => {
        const regions = new URL(route.request().url()).searchParams.get('regions')?.split(',') ?? [];
        const networks = Object.fromEntries(regions.map(slug => [slug, { type: 'FeatureCollection', features: byNetwork[slug] ?? [], status: 'ok' }]));
        return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ networks }) });
    });
