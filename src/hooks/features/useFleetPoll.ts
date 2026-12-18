import { useEffect } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { usePreferencesStore } from '@/state/preferencesStore';
import { useViewportStore } from '@/state/viewportStore';
import { useFleetRegions, useIsViewTooWide } from '@/hooks/data/useFleetRegions';
import { networkVehiclesQueryOptions, recutOtherFleets } from '@/hooks/data/useVehicles';
import { fleetCutBounds } from '@/lib/map/view';

/**
 * The one fleet poll, every `refreshIntervalS`: every other consumer only reads the query, as each subscriber's
 * interval would run its own timer, out of step, and fetch the fleet once more. Between polls, recuts the other
 * networks to a new view (`recutOtherFleets`). Zoomed out too far to show vehicles, it pauses. Mount once, with the map.
 */
export const useFleetPoll = () => {
    const client = useQueryClient();
    const selectedCity = usePreferencesStore(s => s.selectedCity);
    const refreshMs = usePreferencesStore(s => s.refreshIntervalS) * 1000;
    const regions = useFleetRegions();
    const debouncedBounds = useViewportStore(s => s.debouncedBounds);
    const viewBox = useViewportStore(s => s.viewBox);
    const isTooWide = useIsViewTooWide();
    const bounds = fleetCutBounds(debouncedBounds, viewBox);
    const { dataUpdatedAt } = useQuery({
        ...networkVehiclesQueryOptions(selectedCity, regions, isTooWide ? 0 : refreshMs),
        enabled: !!regions,
        notifyOnChangeProps: ['dataUpdatedAt'],
    });

    // A poll that started before the pan lands cut to the old view: checked again after each one.
    useEffect(() => {
        if (isTooWide || !dataUpdatedAt) return;
        const controller = new AbortController();
        void recutOtherFleets(client, selectedCity, regions, bounds, controller.signal);
        return () => controller.abort();
    }, [client, selectedCity, regions, bounds, dataUpdatedAt, isTooWide]);
};
