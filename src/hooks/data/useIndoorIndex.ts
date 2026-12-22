import { useQuery } from '@tanstack/react-query';
import { INDOOR_MAP } from '@/config/map';
import { QUERY_TIMING_MS } from '@/config/data';
import { queryKeys } from '@/lib/queryKeys';
import type { IndoorIndex } from '@/types';
import { buildFileQuery } from '@/lib/dataBuild';

const NO_STATIONS: IndoorIndex = { version: 4, stations: {} };

const indoorIndexQuery = buildFileQuery({
    queryKey: queryKeys.indoorIndex,
    load: read => read('index.json'),
    parse: (data): IndoorIndex => {
        const index = data as IndoorIndex;
        return index.version === NO_STATIONS.version ? index : NO_STATIONS;
    },
    checkMs: INDOOR_MAP.INDEX_REFRESH_MS,
    gcTime: QUERY_TIMING_MS.STATIC_METADATA_GC,
    retry: false,
});

/**
 * The stations with a floor plan (`indoor/index.json`); loaded only once the map is close enough to need it.
 * An index of another format version (before or after a departs-data release) reads as empty.
 */
export function useIndoorIndex(enabled: boolean) {
    return useQuery({ ...indoorIndexQuery('indoor'), enabled });
}
