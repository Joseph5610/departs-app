import { useMemo } from 'react';
import { usePreferencesStore } from '@/state/preferencesStore';
import { useViewportStore } from '@/state/viewportStore';
import { fleetsInView } from '@/domain/cities';
import { useVisibleCities } from './useCities';
import { useNetworkCoverage, useNetworkCoverageSettled } from './useNetworkCoverage';

/** What one fleet poll asks for: the networks, comma-joined, and the view the others than the selected one are cut to. */
export interface FleetScope {
    regions: string;
    bounds: string | null;
}

/**
 * The map's fleet poll (`/api/vehicles`): the networks reaching into the view (`fleetsInView`), and with others than
 * the selected one, the tile-snapped view they are cut to. `regions` is empty while no city is selected or the
 * coverages still load, so the first poll already asks for every network in view, not once more per coverage.
 */
export const useFleetRegions = (): FleetScope => {
    const cities = useVisibleCities();
    const coverages = useNetworkCoverage();
    const isSettled = useNetworkCoverageSettled();
    const selectedCity = usePreferencesStore(s => s.selectedCity);
    const viewBox = useViewportStore(s => s.viewBox);
    const tileBounds = useViewportStore(s => s.debouncedBounds);
    const regions = useMemo(
        () => (selectedCity && isSettled ? fleetsInView(cities, coverages, selectedCity, viewBox).join(',') : ''),
        [cities, coverages, selectedCity, isSettled, viewBox]
    );
    // The selected network alone is polled in full, without the view, so its URL stays one for every client of the city.
    const bounds = regions.includes(',') ? tileBounds : null;
    return useMemo(() => ({ regions, bounds }), [regions, bounds]);
};
