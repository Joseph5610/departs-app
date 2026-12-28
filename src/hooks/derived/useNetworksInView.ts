import { useMemo } from 'react';
import { useVisibleCities } from '@/hooks/data/useCities';
import { useNetworkCoverage } from '@/hooks/data/useNetworkCoverage';
import { usePreferencesStore } from '@/state/preferencesStore';
import { useViewportStore } from '@/state/viewportStore';
import { usePlaces } from '@/hooks/data/usePlaces';
import { useStops } from '@/hooks/data/useStops';
import { networksInView, networksWithOwnStops, prominentNetworks } from '@/domain/cities';
import { coveredBy } from '@/domain/stops';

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

/**
 * The networks in view with a stop the selected city's network lacks: the ones the map has to load. With a stop-type
 * filter all of them, as it may hide the selected city's stop and not the neighbour's, and so where its own stops cannot be loaded.
 */
export const useNetworksToDraw = (): readonly string[] => {
    const networks = useNetworksInView();
    const coverages = useNetworkCoverage();
    const { places, isPending } = usePlaces(networks.length > 0);
    const selectedCity = usePreferencesStore(s => s.selectedCity);
    const { model, isLoading } = useStops();
    const isFiltered = usePreferencesStore(s => s.stopTypeFilter.length > 0);
    const needsAll = isFiltered || (!model && !isLoading);
    const bounds = useViewportStore(s => s.viewBox);
    const kind = useViewportStore(s => (s.isPlatformZoom ? 'platforms' : 'stations'));
    const key = useMemo(() => {
        if (needsAll) return networks.join(',');
        if (!bounds || isPending) return '';
        return networksWithOwnStops(networks, coverages, city => coveredBy(selectedCity, city, kind, places, model), bounds).join(',');
    }, [networks, coverages, places, isPending, selectedCity, model, needsAll, bounds, kind]);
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
