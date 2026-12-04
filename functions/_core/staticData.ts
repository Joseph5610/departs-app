import { appClient } from './ApiClient';
import { STATIC_DATA_CONFIG } from './config';
import { DATA_BUILD_CHECK_MS, dataBuildUrl, readDataBuild, staticDataUrl } from '../../shared/staticData';

/**
 * A dataset's published build on the static data host: the files it is read from, and the key of everything
 * derived from them. Every cache of static data is keyed by its build, so a publish never meets a copy of
 * another build's file under the same key.
 */
export interface StaticBuild {
    /** Prefix of a cache key for anything read or derived from this build's files, e.g. `brno@a1b2c3d4e5f6`. */
    readonly key: string;
    /** One of the build's files; a 404 means a newer build replaced this one, which the next `currentBuild` reads. */
    fetch(path: string): Promise<Response>;
}

interface KnownBuild {
    build: StaticBuild;
    id: string | null;
    checkedAt: number;
}

/** Each dataset's build as last read from its `current.json`. Holds settled values only. */
const known = new Map<string, KnownBuild>();

function toStaticBuild(dataset: string, id: string | null): StaticBuild {
    const ttl = id === null ? STATIC_DATA_CONFIG.LEGACY_FILE_TTL_S : STATIC_DATA_CONFIG.BUILD_FILE_TTL_S;
    return {
        key: id === null ? dataset : `${dataset}@${id}`,
        async fetch(path) {
            const res = await appClient.fetch(staticDataUrl(dataset, id, path), {
                cacheTtl: ttl,
                cf: { cacheEverything: true, cacheTtlByStatus: { '200-299': ttl, '300-599': 0 } },
            });
            if (res.status === 404 && known.get(dataset)?.id === id) known.delete(dataset);
            return res;
        },
    };
}

/** The build `current.json` names; null for the unversioned layout, `previous` when it cannot be read. */
async function readBuildId(dataset: string, nowMs: number, previous: string | null): Promise<string | null> {
    try {
        const res = await appClient.fetch(dataBuildUrl(dataset, nowMs));
        // Data published before builds has no current.json; drop this once every dataset has one.
        if (res.status === 404) return null;
        if (!res.ok) return previous;
        return readDataBuild(await res.json()) ?? previous;
    } catch (e) {
        console.error(`Failed to read the current build of ${dataset}:`, e);
        return previous;
    }
}

/** The build `dataset` (a city slug, `indoor`, `platforms`) is published as, read again at most once a minute. */
export async function currentBuild(dataset: string): Promise<StaticBuild> {
    const now = Date.now();
    const held = known.get(dataset);
    if (held && now - held.checkedAt < DATA_BUILD_CHECK_MS) return held.build;

    const id = await readBuildId(dataset, now, held?.id ?? null);
    const build = held && held.id === id ? held.build : toStaticBuild(dataset, id);
    known.set(dataset, { build, id, checkedAt: now });
    return build;
}
