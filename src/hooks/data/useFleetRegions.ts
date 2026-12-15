import { useMemo } from 'react';
import { usePreferencesStore } from '@/state/preferencesStore';
import { neighbourNetworks } from '@/domain/cities';
import { useVisibleCities } from './useCities';
import { useNetworkCoverage, useNetworkCoverageSettled } from './useNetworkCoverage';

/**
 * The networks the map polls as one `/api/vehicles?regions=` request: the selected city's and those sharing
 * its ground, sorted and comma-joined as the endpoint wants them. Empty while no city is selected or the
 * coverages still load: the poll starts once with every neighbour, not once per coverage as each arrives.
 */
export const useFleetRegions = (): string => {
    const cities = useVisibleCities();
    const coverages = useNetworkCoverage();
    const isSettled = useNetworkCoverageSettled();
    const selectedCity = usePreferencesStore(s => s.selectedCity);
    return useMemo(
        () => (selectedCity && isSettled ? [selectedCity, ...neighbourNetworks(cities, coverages, selectedCity)].sort().join(',') : ''),
        [cities, coverages, selectedCity, isSettled]
    );
};
