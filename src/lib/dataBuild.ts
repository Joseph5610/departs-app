import './zodConfig';
import { z } from 'zod/mini';
import { queryOptions, type QueryClient, type QueryKey } from '@tanstack/react-query';
import { DATA_BUILD_CHECK_MS, DATA_BUILD_RECHECK_MS, dataBuildUrl, readDataBuild, readDataBuildFailure, staticDataUrl, type DataBuildFailure } from '@shared/staticData';
import { isAppError, type AppError } from '@/types';
import { apiFetch } from './apiClient';
import { createDevicePersister, deviceCacheStaleTime } from './deviceCache';
import { queryKeys } from './queryKeys';

interface DataBuild {
    build: string;
    /** Set while newer builds fail and `build` is the last one that succeeded. */
    failure: DataBuildFailure | null;
}

/** The build a static dataset (a city slug, `indoor`, `platforms`) is published as. */
export const dataBuildQueryOptions = (dataset: string) => queryOptions({
    queryKey: queryKeys.dataBuild(dataset),
    queryFn: async ({ client, queryKey, signal }): Promise<DataBuild> => {
        // Invalidated by `fetchBuildFile` when a file of the known build is gone.
        const maxAgeMs = client.getQueryState(queryKey)?.isInvalidated ? DATA_BUILD_RECHECK_MS : DATA_BUILD_CHECK_MS;
        const file = await apiFetch<unknown>(dataBuildUrl(dataset, Date.now(), maxAgeMs), { signal });
        const build = readDataBuild(file);
        if (build === null) throw new Error(`${dataset}/current.json names no build`);
        return { build, failure: readDataBuildFailure(file) };
    },
    staleTime: DATA_BUILD_CHECK_MS,
});

/** Reads `path` of `build`; a 404 has the dataset's build read again, as a newer build may have replaced it. */
export async function fetchBuildFile<T>(client: QueryClient, dataset: string, build: string, path: string, signal?: AbortSignal): Promise<T> {
    try {
        return await apiFetch<T>(staticDataUrl(dataset, build, path), { signal });
    } catch (error) {
        if (isAppError(error) && error.status === 404) void client.invalidateQueries({ queryKey: queryKeys.dataBuild(dataset) });
        throw error;
    }
}

/** Reads `path` of the dataset's current build, for files the query key already names by their own version. */
export async function fetchStaticData<T>(client: QueryClient, dataset: string, path: string, signal?: AbortSignal): Promise<T> {
    const { build } = await client.fetchQuery(dataBuildQueryOptions(dataset));
    return fetchBuildFile<T>(client, dataset, build, path, signal);
}

/** What was read from a dataset's files, with the build all of it came from. */
export interface BuildCopy<T> {
    build: string;
    file: T;
}

const buildCopySchema = z.object({ build: z.string(), file: z.unknown() });

const copyFile = <T>(copy: BuildCopy<T>): T => copy.file;

interface BuildFile<T> {
    queryKey: (dataset: string) => QueryKey;
    /** Reads the file, or several joined by id: `read` serves one build only, so they always match. */
    load: (read: (path: string) => Promise<unknown>) => Promise<unknown>;
    /** Validates a download and a copy saved on the device alike. */
    parse: (data: unknown) => T;
    /** How long before `current.json` is asked again; the file is downloaded only when it names another build. */
    checkMs: number;
    gcTime: number;
    /** Kept on the device (IndexedDB) across launches. */
    onDevice?: boolean;
    retry?: boolean;
}

/**
 * Query options, by dataset, of a file shown from the copy at hand and downloaded again once a newer build is
 * published (`refreshReplacedBuilds`). Files naming trips are keyed by `useDataBuild` instead: another
 * build's copy of those must not be shown even for a moment.
 */
export function buildFileQuery<T>({ queryKey: keyOf, load, parse, checkMs, gcTime, onDevice = false, retry }: BuildFile<T>) {
    const persister = onDevice ? createDevicePersister((data): BuildCopy<T> => {
        const copy = buildCopySchema.parse(data);
        return { build: copy.build, file: parse(copy.file) };
    }) : undefined;

    return (dataset: string) => {
        const queryKey = keyOf(dataset);
        return queryOptions<BuildCopy<T>, AppError, T>({
            queryKey,
            queryFn: async ({ client, signal }): Promise<BuildCopy<T>> => {
                const { build } = await client.fetchQuery(dataBuildQueryOptions(dataset));
                const held = client.getQueryData<BuildCopy<T>>(queryKey);
                if (held?.build === build) return held;
                return { build, file: parse(await load(path => fetchBuildFile<unknown>(client, dataset, build, path, signal))) };
            },
            select: copyFile<T>,
            staleTime: onDevice ? deviceCacheStaleTime(checkMs) : checkMs,
            gcTime,
            meta: { dataset },
            ...(persister && { persister }),
            ...(retry !== undefined && { retry }),
        });
    };
}

/** Downloads every `buildFileQuery` file again once its dataset's `current.json` names another build than its copy's. */
export function refreshReplacedBuilds(client: QueryClient): () => void {
    const cache = client.getQueryCache();
    /** Compared only when the id changes: a failing download re-reads `current.json`, which must not start it again. */
    const seen = new Map<string, string>();

    const refreshIfReplaced = (queryKey: QueryKey, dataset: string) => {
        const current = client.getQueryData(dataBuildQueryOptions(dataset).queryKey)?.build;
        const held = client.getQueryData<BuildCopy<unknown>>(queryKey)?.build;
        if (current !== undefined && held !== undefined && held !== current) {
            void client.invalidateQueries({ queryKey, exact: true }, { cancelRefetch: false });
        }
    };

    return cache.subscribe((event) => {
        if (event.type !== 'updated' || event.action.type !== 'success') return;
        const { queryKey, meta } = event.query;
        if (typeof meta?.dataset === 'string') {
            refreshIfReplaced(queryKey, meta.dataset);
            return;
        }
        const [scope, dataset] = queryKey;
        if (scope !== queryKeys.dataBuild('')[0] || typeof dataset !== 'string') return;
        const build = client.getQueryData(dataBuildQueryOptions(dataset).queryKey)?.build;
        if (build === undefined || seen.get(dataset) === build) return;
        seen.set(dataset, build);
        for (const query of cache.findAll({ predicate: q => q.meta?.dataset === dataset })) refreshIfReplaced(query.queryKey, dataset);
    });
}
