import '@/lib/zodConfig';
import { z } from 'zod/mini';
import { useMemo } from 'react';
import { queryOptions, useQueries, useQuery } from '@tanstack/react-query';
import { usePreferencesStore } from '@/state/preferencesStore';
import { useCityConfig } from './useCities';
import { useModeColors, useModeColorsOf } from './useNetworkCoverage';
import { apiFetch } from '@/lib/apiClient';
import { DEVICE_CACHE, EXTERNAL_URLS, QUERY_TIMING_MS } from '@/config/data';
import { FRONTEND_CITIES_CONFIG } from '@/config/cities';
import { ROUTE_TYPE_ORDER } from '@/config/transit';
import { EMPTY_ROUTE_METADATA, indexRouteMetadata, NO_TYPE_COLORS, type RouteMetadata, type RouteTypeColors } from '@/domain/routes';
import type { RouteInfo } from '@/types';
import { createDevicePersister, deviceCacheStaleTime } from '@/lib/deviceCache';
import { queryKeys } from '@/lib/queryKeys';

/** departs-data publishes the app's vehicle types; a GTFS `route_type` code is rejected, never translated here. */
const routesFileSchema = z.record(z.string(), z.object({
    name: z.string(),
    type: z.enum([...ROUTE_TYPE_ORDER, 'unknown']),
    route_color: z.string(),
    night: z.optional(z.literal(true)),
}));

const routesPersister = createDevicePersister((data) => routesFileSchema.parse(data));

/** The colours a city's unlisted lines take by mode: its mode colours where it colours them, else none. */
export const unlistedLineColors = (city: string, modeColors: RouteTypeColors | undefined): RouteTypeColors =>
    (FRONTEND_CITIES_CONFIG[city]?.colorsUnlistedLines && modeColors) || NO_TYPE_COLORS;

/** Per routes file, so every observer of a city gets the same lookups, which downstream `memoizeLast` pipelines key on. */
const built = new WeakMap<Record<string, RouteInfo>, { typeColors: RouteTypeColors; metadata: RouteMetadata }>();

export const buildRouteMetadata = (data: Record<string, RouteInfo>, typeColors: RouteTypeColors): RouteMetadata => {
    const existing = built.get(data);
    if (existing?.typeColors === typeColors) return existing.metadata;
    const metadata = indexRouteMetadata(data, typeColors);
    built.set(data, { typeColors, metadata });
    return metadata;
};

export const routesQueryOptions = (city: string) => queryOptions({
    queryKey: queryKeys.routeMetadata(city),
    queryFn: async () => routesFileSchema.parse(await apiFetch<unknown>(`${EXTERNAL_URLS.STATIC_DATA}/${city}/routes.json?v=${DEVICE_CACHE.VERSION}`)),
    staleTime: deviceCacheStaleTime(QUERY_TIMING_MS.STATIC_METADATA_STALE),
    gcTime: QUERY_TIMING_MS.STATIC_METADATA_GC,
    persister: routesPersister,
});

/**
 * A city's route branding (name/color), read straight from the static data CDN - the same file the
 * backend's own `routesByName` lookup reads, fetched directly instead of embedded in API responses.
 * For the selected city unless `city` names another; null reads nothing.
 */
export function useRouteMetadata(city?: string | null): RouteMetadata {
    const ownCity = usePreferencesStore(s => s.selectedCity);
    const selectedCity = city === undefined ? ownCity : city;
    const modeColors = useModeColors(selectedCity ?? '');
    const typeColors = useCityConfig(selectedCity ?? undefined).colorsUnlistedLines ? modeColors : NO_TYPE_COLORS;

    const { data } = useQuery({ ...routesQueryOptions(selectedCity ?? ''), enabled: !!selectedCity });

    return data ? buildRouteMetadata(data, typeColors) : EMPTY_ROUTE_METADATA;
}

/** Route metadata of several cities at once; a city still loading is missing from the map. Pass a stable `cities`. */
export function useRouteMetadataOf(cities: readonly string[]): ReadonlyMap<string, RouteMetadata> {
    const files = useQueries({
        queries: cities.map(city => routesQueryOptions(city)),
        combine: results => results.map(result => result.data),
    });
    const modeColors = useModeColorsOf(cities);
    return useMemo(() => {
        const metadata = new Map<string, RouteMetadata>();
        cities.forEach((city, index) => {
            const file = files[index];
            if (file) metadata.set(city, buildRouteMetadata(file, unlistedLineColors(city, modeColors[index])));
        });
        return metadata;
    }, [cities, files, modeColors]);
}
