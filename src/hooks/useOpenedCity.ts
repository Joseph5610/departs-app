import { useLocationProperty } from 'wouter/use-browser-location';
import { FRONTEND_CITIES_CONFIG } from '@/config/cities';
import { detailCityOf } from '@/lib/routes';
import { usePreferencesStore } from '@/state/preferencesStore';

const cityInUrl = (): string | null => detailCityOf(window.location.pathname);
const noCity = () => null;

/**
 * The network of the open stop or trip, which its URL names; the selected region when neither is open. The panel, the
 * trip's line on the map and its live position belong to it, everything else to the selected region, which opening never changes.
 */
export const useOpenedCity = (): string => {
    const city = useLocationProperty(cityInUrl, noCity);
    const selectedCity = usePreferencesStore(s => s.selectedCity);
    return city !== null && Object.hasOwn(FRONTEND_CITIES_CONFIG, city) ? city : selectedCity;
};

/** Whether the map's fleet poll covers `city` wherever the map is: the selected region and the open stop's or trip's network. */
export const useIsFleetPolled = (city: string | undefined): boolean => {
    const selectedCity = usePreferencesStore(s => s.selectedCity);
    const openedCity = useOpenedCity();
    return !!city && (city === selectedCity || city === openedCity);
};
