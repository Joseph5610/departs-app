import '@/lib/zodConfig';
import { z } from 'zod/mini';
import { queryOptions, useQueries, useQuery } from '@tanstack/react-query';
import { memoizeLast } from '@/lib/memoize';
import { createDevicePersister, deviceCacheStaleTime } from '@/lib/deviceCache';
import { QUERY_TIMING_MS } from '@/config/data';
import { STOP_BADGE } from '@/config/mapLayers';
import { networkModeColors } from '@/domain/routes';
import type { NetworkCoverage, RouteType } from '@/types';
import type { CityFacts } from '@shared/cities';
import { useVisibleCities } from './useCities';
import { queryKeys } from '@/lib/queryKeys';
import { fetchStaticData } from './useDataBuild';

const coverageSchema = z.object({
    cell: z.number().check(z.positive()),
    cells: z.record(z.string(), z.number()),
    mode_colors: z.optional(z.record(z.string(), z.string())),
});

const coveragePersister = createDevicePersister((data): NetworkCoverage => coverageSchema.parse(data));

/** A network's `coverage.json`, kept on the device; a few kilobytes. */
export const coverageQueryOptions = (city: string) => queryOptions({
    queryKey: queryKeys.coverage(city),
    queryFn: async ({ client, signal }) => coverageSchema.parse(await fetchStaticData<unknown>(client, city, 'coverage.json', signal)),
    staleTime: deviceCacheStaleTime(QUERY_TIMING_MS.STATIC_METADATA_STALE),
    gcTime: QUERY_TIMING_MS.STATIC_METADATA_GC,
    persister: coveragePersister,
    retry: false,
});

/** A network's colour for every mode, the app's own until its coverage file has loaded. */
export const modeColorsOf = (coverage: NetworkCoverage | undefined): Readonly<Record<RouteType, string>> =>
    networkModeColors(STOP_BADGE.MODE_COLORS, coverage?.mode_colors);

// Keyed on the coverages themselves, not on fresh `[slug, coverage]` pairs, so a render with nothing new keeps the map.
const toMap = memoizeLast((cities: readonly CityFacts[], ...coverages: Array<NetworkCoverage | undefined>): ReadonlyMap<string, NetworkCoverage> => {
    const map = new Map<string, NetworkCoverage>();
    cities.forEach((city, i) => {
        const coverage = coverages[i];
        if (coverage) map.set(city.slug, coverage);
    });
    return map;
});

/**
 * Where each network the user can pick has stops, by slug, from its `coverage.json` on the static
 * data CDN. A network without the file is never overlaid or switched to, so the map stays on the
 * selected city until departs-data publishes it.
 */
export function useNetworkCoverage(): ReadonlyMap<string, NetworkCoverage> {
    const cities = useVisibleCities();
    const results = useQueries({ queries: cities.map(city => coverageQueryOptions(city.slug)) });
    return toMap(cities, ...results.map(result => result.data));
}

const isSettled = (results: Array<{ isPending: boolean }>): boolean => results.every(result => !result.isPending);

/** Whether every pickable network's coverage has loaded or failed, so the networks sharing ground are known. */
export function useNetworkCoverageSettled(): boolean {
    const cities = useVisibleCities();
    return useQueries({ queries: cities.map(city => coverageQueryOptions(city.slug)), combine: isSettled });
}

/** The network's colour for every mode (stop badges, network lines), as departs-data publishes it. */
export function useModeColors(city: string): Readonly<Record<RouteType, string>> {
    const { data } = useQuery({ ...coverageQueryOptions(city), enabled: !!city, select: modeColorsOf });
    return data ?? STOP_BADGE.MODE_COLORS;
}

const dataOf = <T,>(results: Array<{ data: T | undefined }>): Array<T | undefined> => results.map(result => result.data);

/** `useModeColors` for several networks at once, in `cities` order; a network still loading has the app's own. */
export function useModeColorsOf(cities: readonly string[]): Array<Readonly<Record<RouteType, string>> | undefined> {
    return useQueries({ queries: cities.map(city => ({ ...coverageQueryOptions(city), select: modeColorsOf })), combine: dataOf });
}
