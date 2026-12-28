import { QueryClient, QueryObserver } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NOW } from '@/test/factories';
import { buildFileQuery, dataBuildQueryOptions, fetchBuildFile, refreshReplacedBuilds } from './dataBuild';

/** Two files joined by id, as `stops.json` and `routes.json` are. */
const pairQuery = buildFileQuery({
    queryKey: dataset => ['pair', dataset],
    load: async (read) => {
        const [stops, routes] = await Promise.all([read('stops.json'), read('routes.json')]);
        return { stops, routes };
    },
    parse: data => data as { stops: unknown; routes: unknown },
    checkMs: 60 * 60_000,
    gcTime: Infinity,
    retry: false,
});

let published: string;
let missing: boolean;
let requested: string[];
let client: QueryClient;
let stop: () => void;

const downloads = () => requested.filter(path => !path.endsWith('current.json'));
const readBuildAgain = () => client.fetchQuery({ ...dataBuildQueryOptions('presov'), staleTime: 0 });

beforeEach(() => {
    vi.useFakeTimers({ now: NOW });
    published = 'a1';
    missing = false;
    requested = [];
    vi.stubGlobal('window', { location: { origin: 'https://app.test' } });
    vi.stubGlobal('fetch', async (input: RequestInfo | URL) => {
        const path = new URL(input instanceof Request ? input.url : String(input)).pathname.replace('/presov/', '');
        requested.push(path);
        if (path === 'current.json') return Response.json({ build: published });
        return missing ? Response.json({}, { status: 404 }) : Response.json({ path });
    });
    client = new QueryClient();
    stop = refreshReplacedBuilds(client);
});

afterEach(() => {
    stop();
    client.clear();
    vi.useRealTimers();
    vi.unstubAllGlobals();
});

const watch = () => new QueryObserver(client, pairQuery('presov')).subscribe(() => {});
const held = () => client.getQueryData(pairQuery('presov').queryKey);

describe('buildFileQuery', () => {
    it('reads files joined by id from one build', async () => {
        watch();
        await vi.advanceTimersByTimeAsync(100);
        expect(held()).toEqual({ build: 'a1', file: { stops: { path: 'a1/stops.json' }, routes: { path: 'a1/routes.json' } } });
    });

    it('keeps its copy without a download while current.json names the same build', async () => {
        await client.fetchQuery(pairQuery('presov'));
        const before = held();
        await vi.advanceTimersByTimeAsync(2 * 60 * 60_000);
        await client.fetchQuery(pairQuery('presov'));
        expect(downloads()).toHaveLength(2);
        expect(held()).toBe(before);
    });
});

describe('fetchBuildFile', () => {
    // The browser and the edge keep each current.json URL, so the same one would name the deleted build again.
    it('has current.json read past its cached copy when a file is gone', async () => {
        const urls: string[] = [];
        const cached = new Map<string, string>();
        vi.stubGlobal('fetch', async (input: RequestInfo | URL) => {
            const url = input instanceof Request ? input.url : String(input);
            if (!url.includes('/current.json')) return Response.json({}, { status: 404 });
            urls.push(url);
            const build = cached.get(url) ?? published;
            cached.set(url, build);
            return Response.json({ build });
        });
        await client.fetchQuery(dataBuildQueryOptions('presov'));
        published = 'b2';
        await expect(fetchBuildFile(client, 'presov', 'a1', 'stops.json')).rejects.toMatchObject({ status: 404 });
        expect((await client.fetchQuery(dataBuildQueryOptions('presov'))).build).toBe('b2');
        expect(urls).toHaveLength(2);
    });
});

describe('refreshReplacedBuilds', () => {
    it('downloads a shown file again as soon as a newer build is seen', async () => {
        watch();
        await vi.advanceTimersByTimeAsync(100);
        published = 'b2';
        await readBuildAgain();
        await vi.advanceTimersByTimeAsync(100);
        expect(held()).toEqual({ build: 'b2', file: { stops: { path: 'b2/stops.json' }, routes: { path: 'b2/routes.json' } } });
    });

    it('replaces a copy of an older build that arrives after the build is known', async () => {
        await readBuildAgain();
        client.setQueryData(pairQuery('presov').queryKey, { build: 'old', file: { stops: {}, routes: {} } });
        watch();
        client.setQueryData(pairQuery('presov').queryKey, { build: 'old', file: { stops: {}, routes: {} } });
        await vi.advanceTimersByTimeAsync(100);
        expect(held()?.build).toBe('a1');
    });

    it('keeps the old copy and does not loop when the new build lacks the file', async () => {
        watch();
        const keepAsking = new QueryObserver(client, dataBuildQueryOptions('presov')).subscribe(() => {});
        await vi.advanceTimersByTimeAsync(100);
        published = 'b2';
        missing = true;
        await readBuildAgain();
        await vi.advanceTimersByTimeAsync(30_000);
        expect(held()?.build).toBe('a1');
        expect(requested.length).toBeLessThan(12);
        keepAsking();
    });
});
