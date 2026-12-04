import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { currentBuild } from './staticData';

const BASE = 'https://data.departs.app';
const NOW = Date.UTC(2026, 11, 4, 20, 0, 0);

/** Serves `pointers` as each dataset's current.json (null: none) and every other file as `{}`; records what was asked. */
function serve(pointers: Record<string, string | null>) {
    const requested: string[] = [];
    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
        requested.push(url);
        const pointer = /\/([^/]+)\/current\.json\?t=\d+$/.exec(url);
        if (!pointer) return new Response('{}', { status: 200 });
        const build = pointers[pointer[1]];
        return build === null ? new Response('Not found', { status: 404 }) : new Response(JSON.stringify({ build }), { status: 200 });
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
        expect(requested).toEqual([`${BASE}/brno/current.json?t=${Math.floor(NOW / 60_000)}`, `${BASE}/brno/a1b2c3/schedule/21.json`]);
    });

    it('reads current.json again only once a minute has passed', async () => {
        const pointers: Record<string, string | null> = { prague: 'old' };
        const requested = serve(pointers);
        await currentBuild('prague');
        pointers.prague = 'new';

        vi.setSystemTime(NOW + 59_000);
        expect((await currentBuild('prague')).key).toBe('prague@old');
        vi.setSystemTime(NOW + 60_000);
        expect((await currentBuild('prague')).key).toBe('prague@new');
        expect(requested.filter(url => url.includes('current.json'))).toHaveLength(2);
    });

    it('reads current.json again at once when a file of its build is gone', async () => {
        const pointers: Record<string, string | null> = { duk: 'old' };
        serve(pointers);
        const old = await currentBuild('duk');
        pointers.duk = 'new';
        vi.stubGlobal('fetch', vi.fn(async (url: string) => (url.includes('/old/')
            ? new Response('Not found', { status: 404 })
            : new Response(JSON.stringify({ build: pointers.duk }), { status: 200 }))));

        await old.fetch('trip_buckets/1.json');
        expect((await currentBuild('duk')).key).toBe('duk@new');
    });

    it('reads the unversioned layout while a dataset has no current.json', async () => {
        const requested = serve({ presov: null });
        const build = await currentBuild('presov');
        await build.fetch('routes.json');

        expect(build.key).toBe('presov');
        expect(requested.at(-1)).toBe(`${BASE}/presov/routes.json`);
    });

    it('keeps the build it knows when current.json cannot be read', async () => {
        serve({ idzk: 'a1' });
        await currentBuild('idzk');
        vi.stubGlobal('fetch', vi.fn(async () => new Response('Bad gateway', { status: 502 })));

        vi.setSystemTime(NOW + 60_000);
        expect((await currentBuild('idzk')).key).toBe('idzk@a1');
    });
});
