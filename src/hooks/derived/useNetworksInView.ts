import { useMemo } from 'react';
import { useVisibleCities } from '@/hooks/data/useCities';
import { useNetworkCoverage } from '@/hooks/data/useNetworkCoverage';
import { usePreferencesStore } from '@/state/preferencesStore';
import { useViewportStore } from '@/state/viewportStore';
import { networksInView, prominentNetworks } from '@/domain/cities';

const NONE: readonly string[] = [];

/**
 * The other networks with stops in the map view (Kladno: DÚK beside PID; Karlovy Vary: PID's long
 * lines), to be shown beside the selected city's, at any zoom the selected city's own stops show.
 */
export const useNetworksInView = (): readonly string[] => {
    const cities = useVisibleCities();
    const coverages = useNetworkCoverage();
    const selectedCity = usePreferencesStore(s => s.selectedCity);
    const bounds = useViewportStore(s => s.viewBox);

    // Keyed by the slugs, so the list keeps its identity while the same networks stay in view.
    const key = useMemo(() => {
        return bounds ? networksInView(cities, coverages, selectedCity, bounds).join(',') : '';
    }, [cities, coverages, selectedCity, bounds]);

    return useMemo(() => (key ? key.split(',') : NONE), [key]);
};

/** The networks in view shown by more than an edge (`prominentNetworks`): the neighbours that alerts, statistics and system status offer. */
export const useProminentNetworks = (): readonly string[] => {
    const networks = useNetworksInView();
    const coverages = useNetworkCoverage();
    const selectedCity = usePreferencesStore(s => s.selectedCity);
    const bounds = useViewportStore(s => s.viewBox);
    const key = useMemo(() => (bounds ? prominentNetworks(networks, coverages, selectedCity, bounds).join(',') : ''), [networks, coverages, selectedCity, bounds]);
    return useMemo(() => (key ? key.split(',') : NONE), [key]);
};
