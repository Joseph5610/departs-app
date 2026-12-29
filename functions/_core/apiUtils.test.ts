import { describe, expect, it } from 'vitest';
import { createRevalidatedResponse } from './apiUtils';

const ALERTS = { alerts: [{ title: 'Výluka linky 12' }] };
const etagOf = async (data: unknown) => (await createRevalidatedResponse(data, 300, null)).headers.get('ETag') ?? '';

describe('an answer a client may already hold', () => {
    it('is sent whole with its tag to a client that holds none', async () => {
        const response = await createRevalidatedResponse(ALERTS, 300, null);
        expect(response.status).toBe(200);
        expect(response.headers.get('ETag')).toMatch(/^W\/"[0-9a-f]{40}"$/);
        expect(await response.json()).toEqual(ALERTS);
    });

    it('is an empty 304 that renews the cached copy while the content is the same', async () => {
        const etag = await etagOf(ALERTS);
        const response = await createRevalidatedResponse(structuredClone(ALERTS), 300, etag);
        expect(response.status).toBe(304);
        expect(await response.text()).toBe('');
        expect(response.headers.get('ETag')).toBe(etag);
        expect(response.headers.get('Cache-Control')).toContain('max-age=300');
    });

    it('is sent whole once the content changes', async () => {
        const response = await createRevalidatedResponse({ alerts: [] }, 300, await etagOf(ALERTS));
        expect(response.status).toBe(200);
        expect(await response.json()).toEqual({ alerts: [] });
    });

    // Proxies turn a weak tag into a strong one and back, and may send several.
    it('knows its tag in a list and without the weak mark', async () => {
        const strong = (await etagOf(ALERTS)).replace('W/', '');
        expect((await createRevalidatedResponse(ALERTS, 300, `"other", ${strong}`)).status).toBe(304);
    });
});
