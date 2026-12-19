import { useMemo } from 'react';
import { useQueries } from '@tanstack/react-query';
import { usePreferencesStore } from '@/state/preferencesStore';
import { useFleetRegions, useIsViewTooWide } from '@/hooks/data/useFleetRegions';
import { networkVehiclesQueryOptions } from '@/hooks/data/useVehicles';

/**
 * The one place that polls fleets, every `refreshIntervalS`: the selected city's and each other network's in view,
 * each its own query, so a slow or failing network never holds another. Every other consumer only reads them, so
 * nothing fetches a fleet out of step. Zoomed out too far to show vehicles, it pauses. Mount once, with the map.
 */
export const useFleetPoll = () => {
    const selectedCity = usePreferencesStore(s => s.selectedCity);
    const refreshMs = usePreferencesStore(s => s.refreshIntervalS) * 1000;
    const regions = useFleetRegions();
    const isTooWide = useIsViewTooWide();
    const interval = isTooWide ? 0 : refreshMs;
    const cities = useMemo(() => (regions ? regions.split(',') : selectedCity ? [selectedCity] : []), [regions, selectedCity]);
    useQueries({ queries: cities.map(city => ({ ...networkVehiclesQueryOptions(city, interval), notifyOnChangeProps: [] })) });
};
