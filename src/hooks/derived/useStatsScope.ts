import { useProminentNetworks } from '@/hooks/derived/useNetworksInView';
import { usePreferencesStore } from '@/state/preferencesStore';
import { useUiStore } from '@/state/uiStore';

/** What the statistics count: the vehicles on screen, or the whole `network`, one of `networks`. */
export const useStatsScope = () => {
    const selectedCity = usePreferencesStore(s => s.selectedCity);
    const isOnScreen = usePreferencesStore(s => s.statsTab === 'screen');
    const picked = useUiStore(s => s.statsNetwork);
    const neighbours = useProminentNetworks();
    // The region's own once the map leaves the picked neighbour, whose vehicles are then no longer polled.
    const network = !isOnScreen && picked && neighbours.includes(picked) ? picked : selectedCity;
    return { isOnScreen, network, networks: [selectedCity, ...neighbours] };
};
