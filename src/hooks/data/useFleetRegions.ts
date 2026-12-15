import { useMemo } from 'react';
import { usePreferencesStore } from '@/state/preferencesStore';
import { useViewportStore } from '@/state/viewportStore';
import { fleetsInView } from '@/domain/cities';
import { useVisibleCities } from './useCities';
import { useNetworkCoverage, useNetworkCoverageSettled } from './useNetworkCoverage';

/**
 * The networks the map polls as one `/api/vehicles?regions=` request (`fleetsInView`), comma-joined as the
 * endpoint wants them. Empty while no city is selected or the coverages still load, so the first poll
 * already asks for every network in view, not once more per coverage as each arrives.
 */
export const useFleetRegions = (): string => {
    const cities = useVisibleCities();
    const coverages = useNetworkCoverage();
    const isSettled = useNetworkCoverageSettled();
    const selectedCity = usePreferencesStore(s => s.selectedCity);
    const viewBox = useViewportStore(s => s.viewBox);
    return useMemo(
        () => (selectedCity && isSettled ? fleetsInView(cities, coverages, selectedCity, viewBox).join(',') : ''),
        [cities, coverages, selectedCity, isSettled, viewBox]
    );
};
