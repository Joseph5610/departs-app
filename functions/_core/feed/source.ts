import type { CityRequestContext } from '../types';
import { getOrFetch } from './cacheManager';

/** What a source returns: the data and when it was read, so age is never guessed. */
export interface Snapshot<T> {
    data: T;
    fetchedAt: number;
}

export interface SourceOptions<T, C = void> {
    /** Cache key, unique per city and feed. */
    key: string;
    ttlMs: number;
    /** Reads the upstream once; null means it could not be read at all. */
    read: (context: C) => Promise<T | null>;
    /** Optional check for data that is technically valid but carries nothing, so the last good answer is kept. */
    isEmpty?: (data: T) => boolean;
}

/**
 * One upstream feed, read at most once per `ttlMs` per isolate.
 *
 * This is the only layer that fetches, decodes and caches; everything above it reads snapshots and
 * never touches the network, which is what keeps a request's cost tied to its answer rather than to
 * the size of the network.
 */
export function createSource<T, C = void>({ key, ttlMs, read, isEmpty }: SourceOptions<T, C>): (context: C) => Promise<Snapshot<T> | null> {
    return (context: C) => getOrFetch<Snapshot<T> | null>(
        key,
        ttlMs,
        async () => {
            const data = await read(context);
            return data === null ? null : { data, fetchedAt: Date.now() };
        },
        (snapshot) => snapshot === null || (isEmpty?.(snapshot.data) ?? false)
    );
}

/** An optional source's snapshot if it arrives within `waitMs`, else null; a slower read keeps going for the next request. */
export async function snapshotWithin<T>(ctx: CityRequestContext, source: Promise<Snapshot<T> | null>, waitMs: number): Promise<Snapshot<T> | null> {
    const read = source.catch(() => null);
    ctx.waitUntil(read);
    let timer: ReturnType<typeof setTimeout> | null = null;
    const timeout = new Promise<null>(resolve => { timer = setTimeout(() => resolve(null), waitMs); });
    try {
        return await Promise.race([read, timeout]);
    } finally {
        clearTimeout(timer);
    }
}

/** Per-snapshot derived data (indexes, mapped collections), built once and collected with the snapshot. */
export function derive<T, D extends object>(snapshot: Snapshot<T>, cache: WeakMap<object, D>, build: () => D): D {
    const existing = cache.get(snapshot);
    if (existing) return existing;
    const built = build();
    cache.set(snapshot, built);
    return built;
}

/**
 * `derive` for an async build. Only a finished build is shared: one still under way belongs to another
 * request and may never settle, so a caller that finds none builds its own.
 */
export async function deriveAsync<D extends object>(snapshot: object, cache: WeakMap<object, D>, build: () => Promise<D>): Promise<D> {
    const existing = cache.get(snapshot);
    if (existing) return existing;
    const built = await build();
    cache.set(snapshot, built);
    return built;
}
