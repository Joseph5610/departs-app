import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { usePathname } from 'wouter/use-browser-location';
import { navigate, stampRegion } from '@/lib/history';
import { getUrlUnlockedCity, usePreferencesStore } from '@/state/preferencesStore';
import { FRONTEND_CITIES_CONFIG } from '@/config/cities';
import { matchRoutePath, regionPath } from '@/lib/routes';

/**
 * Keeps the URL in step with the selected region, never the other way round: the region is read from the URL once, as
 * the app starts (`preferencesStore`), and changed by `switchRegion`. Mount exactly once (MapController).
 *
 * The region is also noted on every history entry, so reloading another network's stop or trip keeps it.
 * `?beta=<slug>` unlocks a hidden region for this device.
 */
export const useRegionUrl = () => {
    const { t } = useTranslation();
    const pathname = usePathname();
    const region = usePreferencesStore(s => s.selectedCity);
    const { setSelectedCity, unlockCity } = usePreferencesStore(s => s.actions);

    useEffect(() => {
        const unlocked = getUrlUnlockedCity();
        if (unlocked) unlockCity(unlocked);
    }, [unlockCity]);

    // Set even when equal: a region taken from the URL is not stored yet, and the next launch at `/` names none.
    useEffect(() => {
        setSelectedCity(usePreferencesStore.getState().selectedCity);
    }, [setSelectedCity]);

    useEffect(() => {
        stampRegion(region);
        const path = regionPath(pathname, region);
        if (path === pathname) return;
        const { city } = matchRoutePath(pathname);
        if (city && !FRONTEND_CITIES_CONFIG[city]) toast(t('errors.unknownCity', { shown: FRONTEND_CITIES_CONFIG[region].name }), { id: 'unknown-city' });
        navigate(`${path}${window.location.search}`, { replace: true });
    }, [pathname, region, t]);
};
