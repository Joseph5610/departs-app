import { queryOptions, useQuery, type QueryClient } from '@tanstack/react-query';
import { apiFetch } from '@/lib/apiClient';
import { queryKeys } from '@/lib/queryKeys';
import { isAppError } from '@/types';
import { DATA_BUILD_CHECK_MS, dataBuildUrl, readDataBuild, staticDataUrl } from '@shared/staticData';

/** The build a static dataset (a city slug, `indoor`, `platforms`) is published as. */
export const dataBuildQueryOptions = (dataset: string) => queryOptions({
    queryKey: queryKeys.dataBuild(dataset),
    queryFn: async ({ signal }) => {
        const build = readDataBuild(await apiFetch<unknown>(dataBuildUrl(dataset, Date.now()), { signal }));
        if (build === null) throw new Error(`${dataset}/current.json names no build`);
        return build;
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

/**
 * Reads `path` of the dataset's current build. A build's files never change, so whatever copy a cache
 * holds of this URL is the one published; how long the query keeps its data is up to the query.
 */
export async function fetchStaticData<T>(client: QueryClient, dataset: string, path: string, signal?: AbortSignal): Promise<T> {
    const build = await client.fetchQuery(dataBuildQueryOptions(dataset));
    return fetchBuildFile<T>(client, dataset, build, path, signal);
}

/**
 * The dataset's current build, for queries keyed by it: those whose files name trips, which every build
 * renumbers, so a copy from another build must not be shown. Undefined until known.
 */
export function useDataBuild(dataset: string, enabled = true): string | undefined {
    return useQuery({ ...dataBuildQueryOptions(dataset), enabled: enabled && !!dataset }).data;
}
