import { useMemo } from 'react';
import { usePreferencesStore } from '@/state/preferencesStore';
import { neighbourNetworks } from '@/domain/cities';
import { useVisibleCities } from './useCities';
import { useNetworkCoverage } from './useNetworkCoverage';

/**
 * The networks the map polls as one `/api/vehicles?regions=` request: the selected city's and those sharing
 * its ground, sorted and comma-joined as the endpoint wants them. Empty while no city is selected.
 */
export const useFleetRegions = (): string => {
    const cities = useVisibleCities();
    const coverages = useNetworkCoverage();
    const selectedCity = usePreferencesStore(s => s.selectedCity);
    return useMemo(
        () => (selectedCity ? [selectedCity, ...neighbourNetworks(cities, coverages, selectedCity)].sort().join(',') : ''),
        [cities, coverages, selectedCity]
    );
};
