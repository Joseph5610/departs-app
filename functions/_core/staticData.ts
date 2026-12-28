import { appClient } from './ApiClient';
import { STATIC_DATA_CONFIG } from './config';
import { dropCachedPrefix } from './feed/cacheManager';
import { DATA_BUILD_CHECK_MS, DATA_BUILD_RECHECK_MS, dataBuildUrl, readDataBuild, staticDataUrl } from '../../shared/staticData';

/**
 * A dataset's published build on the static data host: the files it is read from, and the key of everything
 * derived from them. Every cache of static data is keyed by its build, so a publish never meets a copy of
 * another build's file under the same key.
 */
export interface StaticBuild {
    /** Prefix of a cache key for anything read or derived from this build's files, e.g. `brno@a1b2c3d4e5f6`; `getOrFetch` keys start with `<key>/`. */
    readonly key: string;
    /** One of the build's files; a 404 has `current.json` read again soon, in case a newer build replaced this one. */
    fetch(path: string): Promise<Response>;
}

interface KnownBuild {
    build: StaticBuild;
    id: string;
    checkedAt: number;
    /** Set once a file was missing from the build: a newer one may have replaced it. */
    isDoubted: boolean;
}

/** Each dataset's build as last read from its `current.json`. Holds settled values only. */
const known = new Map<string, KnownBuild>();

function toStaticBuild(dataset: string, id: string): StaticBuild {
    const ttl = STATIC_DATA_CONFIG.BUILD_FILE_TTL_S;
    return {
        key: `${dataset}@${id}`,
        async fetch(path) {
            // Zone cache only, no Cache API copy: one subrequest per file, as a board reads dozens of them.
            const res = await appClient.fetch(staticDataUrl(dataset, id, path), {
                cf: { cacheEverything: true, cacheTtlByStatus: { '200-299': ttl, '300-599': 0 } },
            });
            // A build may simply lack the file, so a 404 hastens the next check without forcing one per request.
            const held = known.get(dataset);
            if (res.status === 404 && held?.id === id && Date.now() - held.checkedAt >= DATA_BUILD_RECHECK_MS) held.isDoubted = true;
            return res;
        },
    };
}

/** Stands in for a dataset whose build is not known yet: every file reads as unavailable, so nothing is fetched or held under a build. */
const unavailableBuild = (dataset: string): StaticBuild => ({
    key: dataset,
    fetch: async () => new Response(null, { status: 503 }),
});

/** The build `current.json` names; null when it cannot be read. */
async function readBuildId(dataset: string, nowMs: number, maxAgeMs: number): Promise<string | null> {
    try {
        const res = await appClient.fetch(dataBuildUrl(dataset, nowMs, maxAgeMs));
        if (!res.ok) {
            console.error(`Failed to read the current build of ${dataset}: ${res.status}`);
            return null;
        }
        return readDataBuild(await res.json());
    } catch (e) {
        console.error(`Failed to read the current build of ${dataset}:`, e);
        return null;
    }
}

/** The build `dataset` (a city slug, `indoor`, `platforms`) is published as, read again at most once per `DATA_BUILD_CHECK_MS`. */
export async function currentBuild(dataset: string): Promise<StaticBuild> {
    const now = Date.now();
    const held = known.get(dataset);
    if (held && !held.isDoubted && now - held.checkedAt < DATA_BUILD_CHECK_MS) return held.build;

    const id = await readBuildId(dataset, now, held?.isDoubted ? DATA_BUILD_RECHECK_MS : DATA_BUILD_CHECK_MS);
    if (id === null) {
        if (held) {
            held.checkedAt = now;
            held.isDoubted = false;
            return held.build;
        }
        // Nothing known to fall back on: this request goes without static data, the next one asks again.
        return unavailableBuild(dataset);
    }
    if (held?.id === id) {
        held.checkedAt = now;
        held.isDoubted = false;
        return held.build;
    }

    // Nothing reads the replaced build again, so what was read from it leaves memory.
    if (held) dropCachedPrefix(`${held.build.key}/`);
    const build = toStaticBuild(dataset, id);
    known.set(dataset, { build, id, checkedAt: now, isDoubted: false });
    return build;
}
