import { describe, expect, it } from 'vitest';
import { createRevalidatedResponse, handleError, readJsonBody } from './apiUtils';
import { ApiError, UpstreamError } from './errors';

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

describe('readJsonBody', () => {
    const post = (body: string, headers?: Record<string, string>) => new Request('https://departs.app/', { method: 'POST', body, headers });

    it('reads a body within the limit, and one that is not JSON as null', async () => {
        expect(await readJsonBody(post('{"a":1}'), 7)).toEqual({ a: 1 });
        expect(await readJsonBody(post('{"a"'), 7)).toBeNull();
    });

    it('answers 413 to a body over the limit, declared or not', async () => {
        for (const request of [post('{"a":12}'), post('{}', { 'Content-Length': '8' })]) {
            expect(await readJsonBody(request, 7)).toMatchObject({ status: 413 });
        }
    });

    it('stops reading an undeclared body once it is over the limit', async () => {
        let sent = 0;
        const body = new ReadableStream<Uint8Array>({
            pull: controller => {
                if (++sent > 100) controller.close();
                else controller.enqueue(new Uint8Array(10));
            },
        });
        const request = new Request('https://departs.app/', { method: 'POST', body, duplex: 'half' } as RequestInit);
        expect(await readJsonBody(request, 25)).toMatchObject({ status: 413 });
        expect(sent).toBeLessThan(10);
    });
});

describe('an error answer', () => {
    it('carries the upstream code when a data source failed, whatever its status', async () => {
        const response = handleError(new UpstreamError('The data provider returned an error (HTTP 404).', 404));
        expect(response.status).toBe(404);
        expect(await response.json()).toEqual({ error: true, message: 'The data provider returned an error (HTTP 404).', status: 404, code: 'UPSTREAM_ERROR' });
    });

    it('has no code when the error is the request\'s or ours', async () => {
        expect(await handleError(new ApiError('Missing', 400)).json()).toEqual({ error: true, message: 'Missing', status: 400 });
    });
});
