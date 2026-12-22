import { useQuery, skipToken } from '@tanstack/react-query';
import { QUERY_TIMING_MS } from '@/config/data';
import { queryKeys } from '@/lib/queryKeys';
import type { IndoorPlan } from '@/types';
import { fetchStaticData } from '@/lib/dataBuild';

/** One station's floor plan (`indoor/<station>.json`); `version` (the file's hash) tells a changed plan from the one held. */
export function useIndoorPlan(station: string | null, version: string | undefined) {
    return useQuery<IndoorPlan>({
        queryKey: queryKeys.indoorPlan(station, version),
        queryFn: station !== null && version !== undefined
            ? ({ client, signal }) => fetchStaticData<IndoorPlan>(client, 'indoor', `${encodeURIComponent(station)}.json`, signal)
            : skipToken,
        staleTime: QUERY_TIMING_MS.STATIC_METADATA_STALE,
        gcTime: QUERY_TIMING_MS.STATIC_METADATA_GC,
        retry: false,
    });
}
