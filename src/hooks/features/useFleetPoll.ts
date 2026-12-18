import { useQuery } from '@tanstack/react-query';
import { usePreferencesStore } from '@/state/preferencesStore';
import { useFleetRegions, useIsViewTooWide } from '@/hooks/data/useFleetRegions';
import { networkVehiclesQueryOptions } from '@/hooks/data/useVehicles';

/**
 * The one fleet poll, every `refreshIntervalS`: every other consumer only reads the query, so nothing fetches the
 * fleet out of step. Zoomed out too far to show vehicles, it pauses. Mount once, with the map.
 */
export const useFleetPoll = () => {
    const selectedCity = usePreferencesStore(s => s.selectedCity);
    const refreshMs = usePreferencesStore(s => s.refreshIntervalS) * 1000;
    const regions = useFleetRegions();
    const isTooWide = useIsViewTooWide();
    useQuery({
        ...networkVehiclesQueryOptions(selectedCity, regions, isTooWide ? 0 : refreshMs),
        enabled: !!regions,
        notifyOnChangeProps: [],
    });
};
