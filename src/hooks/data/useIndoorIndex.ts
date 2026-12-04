import { useQuery } from '@tanstack/react-query';
import { INDOOR_MAP } from '@/config/map';
import { QUERY_TIMING_MS } from '@/config/data';
import { queryKeys } from '@/lib/queryKeys';
import type { IndoorIndex } from '@/types';
import { fetchStaticData } from './useDataBuild';

const NO_STATIONS: IndoorIndex = { version: 4, stations: {} };

/**
 * The stations with a floor plan (`indoor/index.json`); loaded only once the map is close enough to need it.
 * An index of another format version (before or after a departs-data release) reads as empty.
 */
export function useIndoorIndex(enabled: boolean) {
    return useQuery<IndoorIndex>({
        queryKey: queryKeys.indoorIndex(),
        queryFn: async ({ client, signal }) => {
            const index = await fetchStaticData<IndoorIndex>(client, 'indoor', 'index.json', signal);
            return index.version === NO_STATIONS.version ? index : NO_STATIONS;
        },
        enabled,
        staleTime: INDOOR_MAP.INDEX_REFRESH_MS,
        gcTime: QUERY_TIMING_MS.STATIC_METADATA_GC,
        retry: false,
    });
}
