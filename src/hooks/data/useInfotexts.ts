import { useQuery } from '@tanstack/react-query';
import type { Infotext } from '@/types';
import { apiFetch } from '@/lib/apiClient';
import { usePreferencesStore } from '@/state/preferencesStore';
import { useCityConfig } from './useCities';
import { QUERY_TIMING_MS } from '@/config/data';
import { queryKeys } from '@/lib/queryKeys';

/** A city's stop notices (PID infotexts), the selected city's by default; undefined for a city without them. */
export const useInfotexts = (ofCity?: string): Infotext[] | undefined => {
    const selectedCity = usePreferencesStore(s => s.selectedCity);
    const city = ofCity ?? selectedCity;
    const cityConfig = useCityConfig(city);
    const hasInfotexts = Boolean(cityConfig.hasInfotexts);

    const { data } = useQuery<Infotext[]>({
        queryKey: queryKeys.infotexts(city),
        queryFn: () => apiFetch<Infotext[]>(`/${city}/infotexts`),
        enabled: !!city && hasInfotexts,
        refetchInterval: QUERY_TIMING_MS.INFOTEXTS_REFRESH,
        staleTime: QUERY_TIMING_MS.NOTICES_STALE,
        retry: false,
    });
    return data;
};
