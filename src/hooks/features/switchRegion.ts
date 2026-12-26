import { navigate } from '@/lib/history';
import { paths, withCitySegment } from '@/lib/routes';
import { cityOverviewCamera } from '@/lib/map/view';
import { FRONTEND_CITIES_CONFIG } from '@/config/cities';
import { usePreferencesStore } from '@/state/preferencesStore';
import { useMapMetadataStore } from '@/state/mapMetadataStore';

/** What the map does: flies to the region's overview, stays as the user left it (the page too), or jumps to a place in the region. */
type RegionView = 'overview' | 'stay' | { center: [number, number]; zoom: number };

/**
 * The one way the app changes the region: the store, the URL and the map together. A region a link names is
 * taken from the URL instead (`useRouteCitySync`).
 */
export function switchRegion(slug: string, view: RegionView): void {
    const { selectedCity, actions } = usePreferencesStore.getState();
    if (slug === selectedCity) return;
    const map = useMapMetadataStore.getState().mapRef.current?.getMap();

    // Jumps before switching, so `useAutoCitySwitch` finds the map inside the region and doesn't fly to its overview.
    if (typeof view === 'object') map?.jumpTo(view);
    actions.setSelectedCity(slug);

    if (view === 'stay') {
        // The camera params (lat, lng, z) are kept.
        navigate(`${withCitySegment(window.location.pathname, slug)}${window.location.search}`, { replace: true });
        return;
    }
    navigate(paths.city(slug), { replace: view !== 'overview' });
    if (view === 'overview') map?.flyTo(cityOverviewCamera(FRONTEND_CITIES_CONFIG[slug].center));
}
