import { describe, expect, it } from 'vitest';
import { parseFetchError } from './error';

const answer = (status: number, body: unknown) => new Response(typeof body === 'string' ? body : JSON.stringify(body), { status });

describe('parseFetchError', () => {
    it('blames the data source only when the API says so, not by the text or status', async () => {
        expect(await parseFetchError(answer(429, { error: true, message: 'Too many', status: 429, code: 'UPSTREAM_ERROR' })))
            .toMatchObject({ code: 'UPSTREAM_ERROR', isUpstream: true, status: 429, message: 'Too many' });
        expect(await parseFetchError(answer(503, { error: true, message: 'Our data provider page is broken', status: 503 })))
            .toMatchObject({ code: 'APP_ERROR', isUpstream: false, status: 503 });
    });

    it('reads an answer that is not JSON as our error', async () => {
        expect(await parseFetchError(answer(502, '<html>'))).toMatchObject({ code: 'APP_ERROR', isUpstream: false, message: 'HTTP Error 502' });
    });
});
