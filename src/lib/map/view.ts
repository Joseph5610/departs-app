import { FRONTEND_CITIES_CONFIG, FALLBACK_CITY_CONFIG } from '@/config/cities';
import { useGeolocationStore } from '@/state/geolocationStore';
import { usePreferencesStore } from '@/state/preferencesStore';
import { LAUNCH_VIEW, MAP_CAMERA } from '@/config/map';
import { useViewportStore } from '@/state/viewportStore';
import { launchCamera } from '@/domain/cities';
import { matchRoutePath } from '@/lib/routes';

/** The camera the map opens at: see `launchCamera`, for the city in the URL or else the selected one. */
export const getInitialViewState = () => {
    const urlCity = typeof window !== 'undefined' ? matchRoutePath(window.location.pathname).city : null;
    const city = (urlCity && FRONTEND_CITIES_CONFIG[urlCity]) || FRONTEND_CITIES_CONFIG[usePreferencesStore.getState().selectedCity] || FALLBACK_CITY_CONFIG;
    const { lastLocation, lastLocationAt } = useGeolocationStore.getState();
    const { savedCamera, savedCameraAt } = useViewportStore.getState();

    const { camera } = launchCamera({
        lastLocation: lastLocation ? { value: lastLocation, at: lastLocationAt } : null,
        savedCamera: savedCamera ? { value: savedCamera, at: savedCameraAt } : null,
        city,
        now: Date.now(),
        maxAgeMs: LAUNCH_VIEW.SAVED_MAX_AGE_MS,
        zoom: { location: MAP_CAMERA.USER_LOCATION_ZOOM, city: MAP_CAMERA.CITY_OVERVIEW_ZOOM },
    });
    return { latitude: camera.lat, longitude: camera.lng, zoom: camera.zoom };
};

const MAX_MERCATOR_LAT = 85.0511;

const lonToTileX = (lon: number, n: number) => Math.min(n - 1, Math.max(0, Math.floor(((lon + 180) / 360) * n)));

const latToTileY = (lat: number, n: number) => {
    const rad = Math.max(-MAX_MERCATOR_LAT, Math.min(MAX_MERCATOR_LAT, lat)) * Math.PI / 180;
    const y = Math.floor(((1 - Math.log(Math.tan(rad) + 1 / Math.cos(rad)) / Math.PI) / 2) * n);
    return Math.min(n - 1, Math.max(0, y));
};

const tileXToLon = (x: number, n: number) => (x / n) * 360 - 180;

const tileYToLat = (y: number, n: number) => Math.atan(Math.sinh(Math.PI * (1 - (2 * y) / n))) * 180 / Math.PI;

/**
 * Expands `south,west,north,east` bounds outward to the edges of the XYZ map tiles at `tileZoom`.
 * Nearby viewports then produce the same bounds, so they share cached API responses and small pans
 * inside a tile do not change the request.
 */
export const snapBoundsToTiles = (
    south: number,
    west: number,
    north: number,
    east: number,
    tileZoom: number
): [number, number, number, number] => {
    const n = 2 ** tileZoom;
    // Tile y grows southward, so the north edge maps to the smaller index.
    const minX = lonToTileX(west, n);
    const maxX = lonToTileX(east, n) + 1;
    const minY = latToTileY(north, n);
    const maxY = latToTileY(south, n) + 1;
    return [tileYToLat(maxY, n), tileXToLon(minX, n), tileYToLat(minY, n), tileXToLon(maxX, n)];
};

/**
 * A `south,west,north,east` view box snapped outward to map tiles about its own size, for a zoomed-out view the
 * vehicle bounds grid leaves out: pans within those tiles keep one request.
 */
export const snapViewBox = (viewBox: string): string => {
    const [south, west, north, east] = viewBox.split(',').map(Number);
    const tileZoom = Math.max(0, Math.floor(Math.log2(360 / Math.max(east - west, 1e-6))));
    return snapBoundsToTiles(south, west, north, east, tileZoom).map(v => v.toFixed(5)).join(',');
};

/** The view the other networks' fleets are cut to: the vehicle bounds, or zoomed out the snapped view box. */
export const fleetCutBounds = (debouncedBounds: string | null, viewBox: string | null): string | null =>
    debouncedBounds ?? (viewBox ? snapViewBox(viewBox) : null);

/** Camera move to a city's overview, for opening or switching a city. */
export const cityOverviewCamera = (center: [number, number]) => ({
    center,
    zoom: MAP_CAMERA.CITY_OVERVIEW_ZOOM,
    duration: MAP_CAMERA.ANIMATION_MS,
});
