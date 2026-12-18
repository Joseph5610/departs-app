import { useMemo } from 'react';
import { usePreferencesStore } from '@/state/preferencesStore';
import { useViewportStore } from '@/state/viewportStore';
import { fleetsInView, isViewTooWide } from '@/domain/cities';
import { FLEET_VIEW } from '@/config/map';
import { useVisibleCities } from './useCities';
import { useNetworkCoverage, useNetworkCoverageSettled } from './useNetworkCoverage';

/** Whether the map is zoomed out too far to show vehicles: the fleet poll pauses (`useVehicles`). */
export const useIsViewTooWide = () => useViewportStore(s => isViewTooWide(s.viewBox, FLEET_VIEW.MAX_SPAN_DEG));

/**
 * The networks of the map's fleet poll (one `/api/{city}/vehicles` each), comma-joined: those reaching into the last view close
 * enough to show vehicles (`fleetsInView`), so zooming far out keeps the paused poll's key. Until every coverage is
 * read, the selected network alone, so its own vehicles never wait for the others'; empty while no city is selected.
 */
export const useFleetRegions = (): string => {
    const cities = useVisibleCities();
    const coverages = useNetworkCoverage();
    const isSettled = useNetworkCoverageSettled();
    const selectedCity = usePreferencesStore(s => s.selectedCity);
    const viewBox = useViewportStore(s => s.fleetViewBox);
    return useMemo(() => {
        if (!selectedCity) return '';
        return isSettled ? fleetsInView(cities, coverages, selectedCity, viewBox).join(',') : selectedCity;
    }, [cities, coverages, selectedCity, isSettled, viewBox]);
};
