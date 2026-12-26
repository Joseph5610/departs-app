import { useEffect, useMemo } from 'react';
import { useQueries, useQueryClient } from '@tanstack/react-query';
import type { VehicleCollection } from '@/types';
import { usePreferencesStore } from '@/state/preferencesStore';
import { useViewportStore } from '@/state/viewportStore';
import { useOpenedCity } from '@/hooks/useOpenedCity';
import { useFleetRegions, useIsViewTooWide } from '@/hooks/data/useFleetRegions';
import { networkVehiclesQueryOptions } from '@/hooks/data/useVehicles';
import { fleetRefreshMs, hasVehicleNear } from '@/domain/vehicles';
import { FLEET_VIEW } from '@/config/map';
import { queryKeys } from '@/lib/queryKeys';

/**
 * The one place that polls fleets, every `refreshIntervalS`: the selected city's and each other network's in view,
 * each its own query, so a slow or failing network never holds another. A neighbour with no vehicle near the view
 * is polled less often (`fleetRefreshMs`). Every other consumer only reads them, so
 * nothing fetches a fleet out of step. Zoomed out too far to show vehicles, it pauses. Mount once, with the map.
 */
export const useFleetPoll = () => {
    const client = useQueryClient();
    const selectedCity = usePreferencesStore(s => s.selectedCity);
    const refreshMs = usePreferencesStore(s => s.refreshIntervalS) * 1000;
    const view = useViewportStore(s => s.fleetViewBox);
    const openedCity = useOpenedCity();
    const regions = useFleetRegions();
    const isTooWide = useIsViewTooWide();
    const cities = useMemo(() => (regions ? regions.split(',') : selectedCity ? [selectedCity] : []), [regions, selectedCity]);

    const refreshOf = (city: string, fleet: VehicleCollection | null | undefined) =>
        fleetRefreshMs({ fleet, isShown: city === selectedCity || city === openedCity, view, refreshMs });
    useQueries({
        queries: cities.map(city => ({
            ...networkVehiclesQueryOptions(city, refreshMs),
            refetchInterval: (query: { state: { data: VehicleCollection | null | undefined } }) => !isTooWide && refreshOf(city, query.state.data),
            notifyOnChangeProps: [],
        })),
    });

    // A neighbour's fleet the map moved to can be as old as its slow poll.
    useEffect(() => {
        if (isTooWide) return;
        for (const city of cities) {
            if (city === selectedCity || city === openedCity) continue;
            const queryKey = queryKeys.vehicles(city);
            const state = client.getQueryState<VehicleCollection | null>(queryKey);
            if (!state?.data || !view || Date.now() - state.dataUpdatedAt < refreshMs) continue;
            if (hasVehicleNear(state.data, view, FLEET_VIEW.NEAR_MARGIN_DEG)) void client.refetchQueries({ queryKey, exact: true }, { cancelRefetch: false });
        }
    }, [client, cities, selectedCity, openedCity, view, refreshMs, isTooWide]);
};
