import { navigate } from '@/lib/history';
import { paths, withCitySegment } from '@/lib/routes';
import { cityOverviewCamera } from '@/lib/map/view';
import { FRONTEND_CITIES_CONFIG } from '@/config/cities';
import { usePreferencesStore } from '@/state/preferencesStore';
import { useMapMetadataStore } from '@/state/mapMetadataStore';

/** What the map does: flies to the region's overview, stays as the user left it (the page too), or jumps to a place in the region. */
type RegionView = 'overview' | 'stay' | { center: [number, number]; zoom: number };

/**
 * The one way the app changes the region: the store, the URL and the map together. Nothing else moves the map because
 * the region changed, so no later effect can take it away from where this put it.
 */
export function switchRegion(slug: string, view: RegionView): void {
    const { selectedCity, actions } = usePreferencesStore.getState();
    if (slug === selectedCity) return;
    const { pathname, search } = window.location;

    actions.setSelectedCity(slug);
    navigate(view === 'stay' ? `${withCitySegment(pathname, slug)}${search}` : paths.city(slug), { replace: true });

    const map = useMapMetadataStore.getState().mapRef.current?.getMap();
    if (view === 'overview') map?.flyTo(cityOverviewCamera(FRONTEND_CITIES_CONFIG[slug].center));
    else if (view !== 'stay') map?.jumpTo(view);
}
