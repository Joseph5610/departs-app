import { useQuery } from '@tanstack/react-query';
import type { MetroExitsFile } from '@/types';
import { useCityConfig } from './useCities';
import { QUERY_TIMING_MS } from '@/config/data';
import { buildFileQuery } from '@/lib/dataBuild';
import { queryKeys } from '@/lib/queryKeys';

const metroExitsQuery = buildFileQuery({
    queryKey: queryKeys.metroExits,
    load: read => read('metro_exits.json'),
    parse: data => data as MetroExitsFile,
    checkMs: QUERY_TIMING_MS.METRO_EXITS_STALE,
    gcTime: QUERY_TIMING_MS.METRO_EXITS_GC,
    onDevice: true,
});

/** The metro car nearest to each way out (`<city>/metro_exits.json`), loaded once a metro trip needs it. */
export function useMetroExits(city: string, isNeeded: boolean) {
    const hasMetroExits = Boolean(useCityConfig(city).hasMetroExits);
    return useQuery({ ...metroExitsQuery(city), enabled: isNeeded && hasMetroExits });
}
