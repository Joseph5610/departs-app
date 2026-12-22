import { useQuery } from '@tanstack/react-query';
import { QUERY_TIMING_MS } from '@/config/data';
import { INDOOR_MAP } from '@/config/map';
import { queryKeys } from '@/lib/queryKeys';
import type { IndoorPlan, PlatformsIndex } from '@/types';
import { buildFileQuery, fetchStaticData } from '@/lib/dataBuild';

const NO_CITIES: PlatformsIndex = { version: 1, cities: {} };

const platformsIndexQuery = buildFileQuery({
    queryKey: queryKeys.platformsIndex,
    load: read => read('index.json'),
    parse: (data): PlatformsIndex => {
        const platforms = data as PlatformsIndex;
        return platforms.version === NO_CITIES.version ? platforms : NO_CITIES;
    },
    checkMs: INDOOR_MAP.INDEX_REFRESH_MS,
    gcTime: QUERY_TIMING_MS.STATIC_METADATA_GC,
    retry: false,
});

/**
 * The street-level platforms of `city` (tram and train platforms mapped as lines or areas in OpenStreetMap),
 * loaded only once the map is close enough to draw them.
 */
export function usePlatforms(city: string, enabled: boolean) {
    const { data: index } = useQuery({ ...platformsIndexQuery('platforms'), enabled });
    const version = index?.cities[city]?.v;
    return useQuery<IndoorPlan>({
        queryKey: queryKeys.platforms(city, version),
        queryFn: ({ client, signal }) => fetchStaticData<IndoorPlan>(client, 'platforms', `${city}.json`, signal),
        enabled: enabled && version !== undefined,
        staleTime: QUERY_TIMING_MS.STATIC_METADATA_STALE,
        gcTime: QUERY_TIMING_MS.STATIC_METADATA_GC,
        retry: false,
    });
}
