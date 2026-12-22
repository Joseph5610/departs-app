import { expect, test, type APIResponse } from '@playwright/test';

/** What the API answers while a network's own feed is down; a fault of ours is a 500. */
const UPSTREAM_DOWN = new Set([502, 503]);

/**
 * The body of an endpoint that reads a network's live feed, or null when that feed is down: an outage of
 * theirs must not fail CI, so it is only noted on the test.
 */
export async function liveBody<T>(response: APIResponse): Promise<T | null> {
    if (UPSTREAM_DOWN.has(response.status())) {
        test.info().annotations.push({ type: 'upstream down', description: `${response.status()} ${response.url()}` });
        expect((await response.json()).message).toBeTruthy();
        return null;
    }
    expect(response.status()).toBe(200);
    return await response.json() as T;
}
