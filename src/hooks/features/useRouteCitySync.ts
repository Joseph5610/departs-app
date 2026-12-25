import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { usePathname } from 'wouter/use-browser-location';
import { navigate, stampRegion } from '@/lib/history';
import { useRouteParams } from '@/hooks/useRouteParams';
import { getUrlUnlockedCity, usePreferencesStore } from '@/state/preferencesStore';
import { DEFAULT_CITY_SLUG, FRONTEND_CITIES_CONFIG } from '@/config/cities';
import { detailCityOf, paths } from '@/lib/routes';

/**
 * Keeps the selected city in step with the URL. Mount exactly once (MapController).
 *
 * 1. A URL city the bundle knows is written to the store, so hooks that run on map load
 *    (e.g. `useAutoCitySwitch`) see it. A stop or trip opened in the app never moves it (`useOpenedCity`).
 * 2. Invalid persisted or URL cities are corrected, the latter saying so, and the default city's base path is redirected to `/`.
 * 3. The region is noted on every history entry, so reloading another network's stop or trip keeps it.
 * 4. `?beta=<slug>` unlocks a hidden region for this device.
 */
export const useRouteCitySync = () => {
    const { t } = useTranslation();
    const { city, isCityBase } = useRouteParams();
    const setSelectedCity = usePreferencesStore(s => s.actions.setSelectedCity);
    const unlockCity = usePreferencesStore(s => s.actions.unlockCity);
    const selectedCity = usePreferencesStore(s => s.selectedCity);

    // `?beta=<slug>` in the URL keeps a hidden region in this device's city list from now on.
    useEffect(() => {
        const unlocked = getUrlUnlockedCity();
        if (unlocked) unlockCity(unlocked);
    }, [unlockCity]);

    const pathname = usePathname();
    useEffect(() => {
        stampRegion(selectedCity);
    }, [pathname, selectedCity]);

    useEffect(() => {
        const isValid = (slug: string) => Object.hasOwn(FRONTEND_CITIES_CONFIG, slug);
        const safeCity = isValid(selectedCity) ? selectedCity : DEFAULT_CITY_SLUG;

        if (city === DEFAULT_CITY_SLUG && isCityBase) {
            // Set even when equal: the store took it from the URL without persisting it, and `/` no longer names it.
            setSelectedCity(city);
            if (window.location.pathname !== '/') navigate(`/${window.location.search}`, { replace: true });
            return;
        }

        if (city && isValid(city)) {
            if (city !== selectedCity && !detailCityOf(window.location.pathname)) setSelectedCity(city);
            return;
        }

        if (safeCity !== selectedCity) setSelectedCity(safeCity);
        if (!city) return;
        toast(t('errors.unknownCity', { shown: FRONTEND_CITIES_CONFIG[safeCity].name }), { id: 'unknown-city' });
        navigate(safeCity === DEFAULT_CITY_SLUG ? '/' : paths.city(safeCity), { replace: true });
    }, [city, selectedCity, setSelectedCity, isCityBase, t]);
};
