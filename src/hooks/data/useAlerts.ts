import { useQuery } from '@tanstack/react-query';
import type { RSSItem } from '@/types';
import { apiFetch } from '@/lib/apiClient';
import { usePreferencesStore } from '@/state/preferencesStore';
import { useCityConfig } from './useCities';
import { useRouteMetadata } from './useRouteMetadata';
import { QUERY_TIMING_MS } from '@/config/data';
import { resolveAlertLines, withAlertTiming } from '@/domain/alerts';
import { getOrCreate, memoizeLast } from '@/lib/memoize';
import { queryKeys } from '@/lib/queryKeys';

/** One city's pipeline, so the open trip's network and the selected region don't evict each other's results. */
const createPipeline = () => ({ brand: memoizeLast(resolveAlertLines), time: memoizeLast(withAlertTiming) });
const pipelines = new Map<string, ReturnType<typeof createPipeline>>();
const NO_ALERTS: RSSItem[] = [];

/** A city's service alerts (the selected city's by default), timed and branded with its lines; `hasAlerts` is false for a city without a feed. */
export const useAlerts = (ofCity?: string) => {
    const selectedCity = usePreferencesStore(s => s.selectedCity);
    const city = ofCity ?? selectedCity;
    const cityConfig = useCityConfig(city);
    const hasAlerts = Boolean(cityConfig.hasAlerts);
    const { byId, byName, byKordisNumeric } = useRouteMetadata(city);

    const { data, dataUpdatedAt, isLoading } = useQuery<{ alerts: RSSItem[] }>({
        queryKey: queryKeys.alerts(city),
        queryFn: () => apiFetch<{ alerts: RSSItem[] }>(`/${city}/alerts`),
        enabled: !!city && hasAlerts,
        refetchInterval: QUERY_TIMING_MS.ALERTS_REFRESH,
        staleTime: QUERY_TIMING_MS.NOTICES_STALE,
        retry: false,
    });

    const { brand, time } = getOrCreate(pipelines, city, createPipeline);
    const alerts = data ? brand(time(data.alerts ?? NO_ALERTS, dataUpdatedAt), byId, byName, byKordisNumeric) : undefined;
    return { alerts, isLoading, hasAlerts, dataUpdatedAt };
};
