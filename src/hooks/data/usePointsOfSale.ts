import { useQuery } from '@tanstack/react-query';
import { pointOfSaleSchema, type PointOfSale } from '@/types';
import { usePreferencesStore } from '@/state/preferencesStore';
import { useCityConfig } from './useCities';
import { QUERY_TIMING_MS } from '@/config/data';
import { useRouteParams } from '@/hooks/useRouteParams';
import { buildFileQuery } from '@/lib/dataBuild';
import { queryKeys } from '@/lib/queryKeys';

/** Validates each entry on its own, so one malformed point of sale is dropped instead of the whole list. */
const parsePointsOfSale = (json: unknown): PointOfSale[] => {
    if (!Array.isArray(json)) throw new Error('Points of sale: expected an array');
    const valid: PointOfSale[] = [];
    for (const entry of json) {
        const parsed = pointOfSaleSchema.safeParse(entry);
        if (parsed.success) valid.push(parsed.data);
    }
    return valid;
};

const pointsOfSaleQuery = buildFileQuery({
    queryKey: queryKeys.pointsOfSale,
    load: read => read('points-of-sale.json'),
    parse: parsePointsOfSale,
    checkMs: QUERY_TIMING_MS.POINTS_OF_SALE_STALE,
    gcTime: QUERY_TIMING_MS.POINTS_OF_SALE_GC,
    onDevice: true,
});

/** `preload` lets the search load the list while the map layer is still hidden. */
export function usePointsOfSale(preload = false) {
    const showPointsOfSale = usePreferencesStore((s) => s.showPointsOfSale);
    const selectedCity = usePreferencesStore((s) => s.selectedCity);
    const { posId } = useRouteParams();

    const cityConfig = useCityConfig();
    const hasPointsOfSale = Boolean(cityConfig.hasPointsOfSale);
    const isEnabled = (showPointsOfSale || preload || Boolean(posId)) && hasPointsOfSale;

    return useQuery({ ...pointsOfSaleQuery(selectedCity), enabled: isEnabled });
}
