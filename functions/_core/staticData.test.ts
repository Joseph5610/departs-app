import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { currentBuild } from './staticData';
import { getOrFetch } from './feed/cacheManager';
import { DATA_BUILD_CHECK_MS } from '../../shared/staticData';

const BASE = 'https://data.departs.app';
const NOW = Date.UTC(2026, 11, 4, 20, 0, 0);

/** Serves `pointers` as each dataset's current.json (null: none), cached by URL as the edge does, `missing.json` as a 404 and every other file as `{}`; records what was asked. */
function serve(pointers: Record<string, string | null>) {
    const requested: string[] = [];
    const edge = new Map<string, string>();
    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
        requested.push(url);
        const pointer = /\/([^/]+)\/current\.json\?t=\d+$/.exec(url);
        if (url.endsWith('/missing.json')) return new Response('Not found', { status: 404 });
        if (!pointer) return new Response('{}', { status: 200 });
        const build = edge.get(url) ?? pointers[pointer[1]];
        if (build === null) return new Response('Not found', { status: 404 });
        edge.set(url, build);
        return new Response(JSON.stringify({ build }), { status: 200 });
    }));
    return requested;
}

beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
});

afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
});

describe('currentBuild', () => {
    it('reads files of the build current.json names, keyed by it', async () => {
        const requested = serve({ brno: 'a1b2c3' });
        const build = await currentBuild('brno');
        await build.fetch('schedule/21.json');

        expect(build.key).toBe('brno@a1b2c3');
        expect(requested).toEqual([`${BASE}/brno/current.json?t=${Math.floor(NOW / DATA_BUILD_CHECK_MS)}`, `${BASE}/brno/a1b2c3/schedule/21.json`]);
    });

    it('reads current.json again only once the check interval has passed', async () => {
        const pointers: Record<string, string | null> = { prague: 'old' };
        const requested = serve(pointers);
        await currentBuild('prague');
        pointers.prague = 'new';

        vi.setSystemTime(NOW + DATA_BUILD_CHECK_MS - 1_000);
        expect((await currentBuild('prague')).key).toBe('prague@old');
        vi.setSystemTime(NOW + DATA_BUILD_CHECK_MS);
        expect((await currentBuild('prague')).key).toBe('prague@new');
        expect(requested.filter(url => url.includes('current.json'))).toHaveLength(2);
    });

    it('reads current.json again after a 404, at most once per recheck interval', async () => {
        const pointers: Record<string, string | null> = { duk: 'old' };
        const requested = serve(pointers);
        const old = await currentBuild('duk');
        pointers.duk = 'new';
        const pointerReads = () => requested.filter(url => url.includes('current.json')).length;

        vi.setSystemTime(NOW + 5_000);
        await old.fetch('missing.json');
        expect((await currentBuild('duk')).key).toBe('duk@old');

        vi.setSystemTime(NOW + 10_000);
        await old.fetch('missing.json');
        expect((await currentBuild('duk')).key).toBe('duk@new');
        expect(pointerReads()).toBe(2);
    });

    it('drops what was read from a build once a newer one replaces it', async () => {
        const pointers: Record<string, string | null> = { ostrava: 'old' };
        serve(pointers);
        const old = await currentBuild('ostrava');
        await getOrFetch(`${old.key}/routes`, 3_600_000, async () => 'old routes');
        pointers.ostrava = 'new';

        vi.setSystemTime(NOW + DATA_BUILD_CHECK_MS);
        await currentBuild('ostrava');
        expect(await getOrFetch(`${old.key}/routes`, 3_600_000, async () => 'read again')).toBe('read again');
    });

    it('asks again on the next request when current.json cannot be read and no build is known', async () => {
        const requested = serve({});
        vi.stubGlobal('fetch', vi.fn(async (url: string) => {
            requested.push(url);
            return new Response('Bad gateway', { status: 502 });
        }));
        await currentBuild('zlin');
        await currentBuild('zlin');
        expect(requested).toHaveLength(2);
    });

    it('fetches no file while current.json is missing and no build is known', async () => {
        const requested = serve({ presov: null });
        const build = await currentBuild('presov');
        const res = await build.fetch('routes.json');

        expect(res.status).toBe(503);
        expect(requested).toEqual([`${BASE}/presov/current.json?t=${Math.floor(NOW / DATA_BUILD_CHECK_MS)}`]);
    });

    it('keeps the build it knows when current.json cannot be read', async () => {
        serve({ idzk: 'a1' });
        await currentBuild('idzk');
        vi.stubGlobal('fetch', vi.fn(async () => new Response('Bad gateway', { status: 502 })));

        vi.setSystemTime(NOW + DATA_BUILD_CHECK_MS);
        expect((await currentBuild('idzk')).key).toBe('idzk@a1');
    });
});
