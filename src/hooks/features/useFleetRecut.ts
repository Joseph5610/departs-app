import { useEffect } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { usePreferencesStore } from '@/state/preferencesStore';
import { useViewportStore } from '@/state/viewportStore';
import { useFleetRegions, useIsViewTooWide } from '@/hooks/data/useFleetRegions';
import { networkVehiclesReaderOptions, recutOtherFleets } from '@/hooks/data/useVehicles';
import { fleetCutBounds } from '@/lib/map/view';

/** After a pan, recuts the other networks' fleets to the new view between polls (`recutOtherFleets`). Mount once, with the map. */
export const useFleetRecut = () => {
    const client = useQueryClient();
    const selectedCity = usePreferencesStore(s => s.selectedCity);
    const regions = useFleetRegions();
    const debouncedBounds = useViewportStore(s => s.debouncedBounds);
    const viewBox = useViewportStore(s => s.viewBox);
    const isTooWide = useIsViewTooWide();
    const bounds = fleetCutBounds(debouncedBounds, viewBox);
    // A poll that started before the pan lands cut to the old view: checked again after each one.
    const { dataUpdatedAt } = useQuery({ ...networkVehiclesReaderOptions(selectedCity, regions), enabled: !!regions, notifyOnChangeProps: ['dataUpdatedAt'] });

    useEffect(() => {
        if (isTooWide || !regions.includes(',')) return;
        const controller = new AbortController();
        void recutOtherFleets(client, selectedCity, regions, bounds, controller.signal);
        return () => controller.abort();
    }, [client, selectedCity, regions, bounds, dataUpdatedAt, isTooWide]);
};
