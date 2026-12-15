import { useMemo } from 'react';
import { usePreferencesStore } from '@/state/preferencesStore';
import { useViewportStore } from '@/state/viewportStore';
import { fleetsInView } from '@/domain/cities';
import { useVisibleCities } from './useCities';
import { useNetworkCoverage, useNetworkCoverageSettled } from './useNetworkCoverage';

/**
 * The networks of the map's fleet poll (`/api/vehicles`), comma-joined: those reaching into the view
 * (`fleetsInView`). Until every coverage is read, the selected network alone, so its own vehicles never wait for
 * the others'; empty while no city is selected.
 */
export const useFleetRegions = (): string => {
    const cities = useVisibleCities();
    const coverages = useNetworkCoverage();
    const isSettled = useNetworkCoverageSettled();
    const selectedCity = usePreferencesStore(s => s.selectedCity);
    const viewBox = useViewportStore(s => s.viewBox);
    return useMemo(() => {
        if (!selectedCity) return '';
        return isSettled ? fleetsInView(cities, coverages, selectedCity, viewBox).join(',') : selectedCity;
    }, [cities, coverages, selectedCity, isSettled, viewBox]);
};
