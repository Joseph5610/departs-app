import { useMemo } from 'react';
import { alertNetworks } from '@/domain/alerts';
import { useProminentNetworks } from '@/hooks/derived/useNetworksInView';
import { usePreferencesStore } from '@/state/preferencesStore';
import { useUiStore } from '@/state/uiStore';

/** The network whose alerts are shown, `city`, and those to pick from. */
export const useAlertNetworks = () => {
    const selectedCity = usePreferencesStore(s => s.selectedCity);
    const pickedCity = useUiStore(s => s.alertsCity);
    const neighbours = useProminentNetworks();
    const networks = useMemo(() => alertNetworks(selectedCity, neighbours, pickedCity), [selectedCity, neighbours, pickedCity]);
    return { city: pickedCity ?? selectedCity, networks };
};
