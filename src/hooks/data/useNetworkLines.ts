import '@/lib/zodConfig';
import { z } from 'zod/mini';
import { useQuery } from '@tanstack/react-query';
import { usePreferencesStore } from '@/state/preferencesStore';
import { useCityConfig } from './useCities';
import { QUERY_TIMING_MS } from '@/config/data';
import { buildFileQuery } from '@/lib/dataBuild';
import { queryKeys } from '@/lib/queryKeys';
import type { NetworkLineCollection } from '@/types';

/** Checks only the collection's shape; departs-data validates every feature before publishing it. */
const networkLinesSchema = z.looseObject({
    type: z.literal('FeatureCollection'),
    features: z.array(z.unknown()),
});

const networkLinesQuery = buildFileQuery({
    queryKey: queryKeys.networkLines,
    load: read => read('network.json'),
    parse: (data): NetworkLineCollection => {
        networkLinesSchema.parse(data);
        return data as NetworkLineCollection;
    },
    checkMs: QUERY_TIMING_MS.STATIC_METADATA_STALE,
    gcTime: QUERY_TIMING_MS.STATIC_METADATA_GC,
    onDevice: true,
});

/** The selected city's backbone lines from the static data CDN for cities with `hasNetworkLines`, kept on the device (IndexedDB) across launches. */
export function useNetworkLines(): NetworkLineCollection | null {
    const selectedCity = usePreferencesStore(s => s.selectedCity);
    const hasNetworkLines = Boolean(useCityConfig().hasNetworkLines);
    const show = usePreferencesStore(s => s.showNetworkLines);

    const { data } = useQuery({ ...networkLinesQuery(selectedCity), enabled: hasNetworkLines && show });

    return hasNetworkLines ? data ?? null : null;
}
