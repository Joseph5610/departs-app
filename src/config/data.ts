import { SITE } from '@shared/site';
import { DAY_MS, HOUR_MS, MINUTE_MS } from './durations';

export const API_BASE_URL = '/api';

/** Third-party services and project links; hosts here must stay allowed by the CSP in public/_headers. */
export const EXTERNAL_URLS = {
    MAP_STYLES: {
        dark: {
            nolabels: 'https://basemaps.cartocdn.com/gl/dark-matter-nolabels-gl-style/style.json',
            labels: 'https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json',
        },
        light: {
            nolabels: 'https://basemaps.cartocdn.com/gl/voyager-nolabels-gl-style/style.json',
            labels: 'https://basemaps.cartocdn.com/gl/voyager-gl-style/style.json',
        },
    },
    GEOCODER_API: 'https://photon.komoot.io/api/',
    STATIC_DATA: SITE.STATIC_DATA_URL,
    SOURCE_REPO: 'https://github.com/joseph5610/departs-app',
    WALKING_DIRECTIONS: {
        apple: (lat: number, lon: number) => `maps://?daddr=${lat},${lon}&dirflg=w`,
        google: (lat: number, lon: number) => `https://www.google.com/maps/dir/?api=1&destination=${lat},${lon}&travelmode=walking`,
    },
};

/**
 * Live data refresh intervals the user can pick, in seconds. Nothing below the backend's CACHE_TTL.VEHICLES (10s), which would only re-fetch the cached response.
 */
export const REFRESH_INTERVAL_OPTIONS_S = [10, 20, 30] as const;

export type RefreshIntervalS = typeof REFRESH_INTERVAL_OPTIONS_S[number];

export const TRANSIT_REFRESH_S: RefreshIntervalS = 10;

export const TRANSIT_REFRESH_MS = TRANSIT_REFRESH_S * 1000;

/** React Query timings for the data hooks (in milliseconds). Live polling itself runs on TRANSIT_REFRESH_MS. */
export const QUERY_TIMING_MS = {
    /** apiFetch aborts a request that hasn't responded within this time. */
    API_REQUEST_TIMEOUT: 10_000,
    /** A live query older than this is refetched on mount or window focus. */
    LIVE_STALE: 5 * 1000,
    /** How long an unused live query stays in memory, e.g. a vehicle detail that was just closed. */
    LIVE_GC: MINUTE_MS,
    ALERTS_REFRESH: 3 * MINUTE_MS,
    /** Alerts and stop notices older than this are refetched on mount or window focus. */
    NOTICES_STALE: MINUTE_MS,
    /** Stop notices change rarely and the API caches them for 15 min, so polling faster only returns the same copy. */
    INFOTEXTS_REFRESH: 5 * MINUTE_MS,
    /** How long stops are used before being downloaded again. */
    STOPS_STALE: DAY_MS,
    /** Points of sale change roughly monthly. */
    POINTS_OF_SALE_STALE: DAY_MS,
    POINTS_OF_SALE_GC: 7 * DAY_MS,
    /** Metro exits change only with the station layouts in the PID GTFS. */
    METRO_EXITS_STALE: DAY_MS,
    METRO_EXITS_GC: 7 * DAY_MS,
    GEOCODING_STALE: 5 * MINUTE_MS,
    /** Route shapes change only with a timetable export. */
    TRIP_SHAPES_STALE: 4 * HOUR_MS,
    /** Route colors and the fleet register; a device copy is shown instantly and refreshed in the background once older. */
    STATIC_METADATA_STALE: 4 * HOUR_MS,
    /** Device-cached queries stay in memory for the session; the device copy already outlives it. */
    STATIC_METADATA_GC: Infinity,
    /** A shape bucket holds several shapes of up to thousands of points, so an unused one is let go quickly. */
    TRIP_SHAPES_GC: 5 * MINUTE_MS,
};

/** Addressing of the static route shapes on the data CDN; must match `CHUNKING` in the departs-gtfs-data build script. */
export const TRIP_SHAPES_CONFIG = {
    /** `trip_shape_buckets/<bucketOf(trip_id)>.json`: trip id -> shape id. */
    TRIP_BUCKET_COUNT: 512,
    /** `shape_buckets/<bucketOf(shape_id)>.json`: shape id -> geometry. */
    SHAPE_BUCKET_COUNT: 1024,
};

/** Live vehicle polling: a failed poll waits for the next one, and the last good positions stay on the map. */
export const LIVE_VEHICLES_CONFIG = {
    /** Matches the backend's FEED_AGE_S.OFFLINE: positions older than this are dropped, not kept through an outage. */
    MAX_KEPT_AGE_MS: 5 * MINUTE_MS,
};

/** Static data (cities, stops, route colors, fleet, points of sale) kept on the device (IndexedDB) across launches. */
export const DEVICE_CACHE = {
    /** Bump to discard every device's cached static data; also sent as `?v=` on stops and fleet files so browsers skip their HTTP-cached copy. */
    VERSION: 'v56',
    /** The `stops.json` format the app reads (departs-data `STOPS_FILE_VERSION`). */
    STOPS_FILE_VERSION: 1,
    /** Entries older than this are dropped instead of shown while refreshing. */
    MAX_AGE: 14 * DAY_MS,
    /** On a metered connection a copy is refreshed only once older than this, however short its usual stale time. */
    METERED_STALE: DAY_MS,
    /** Files rebuilt with every daily timetable export (route shapes) are kept on the device only this long; stays below `TRIP_SHAPES_STALE`. */
    TIMETABLE_MAX_AGE: 3 * HOUR_MS,
    /** Key prefix of the timetable entries, so pruning applies their own lifetime. */
    TIMETABLE_PREFIX: 'timetable',
    DB_NAME: 'departs',
    STORE_NAME: 'query_cache',
};

/** Pushes of new disruptions on pinned lines, through the same Worker. */
export const DISRUPTION_PUSH_CONFIG = {
    /** Pinned lines are sent to the server this long after the last change, so pinning several sends once. */
    SYNC_DEBOUNCE_MS: 3000,
    /** Unchanged lines are sent again this often, renewing the server's copy well within its 60-day expiry. */
    RENEW_AFTER_MS: 7 * 24 * 3600_000,
};

export const GEOLOCATION_TIMING_MS = {
    /** A position younger than this is flown to directly instead of requesting a fresh fix. */
    FRESH_FIX: 10_000,
    WATCH_TIMEOUT: 15_000,
    WATCH_MAX_AGE: 10_000,
    /** A focus request with no fresh fix after this long gives up. */
    FOCUS_TIMEOUT: 20_000,
};

export const LOCATION_PRIVACY = {
    /** Decimal places kept when the last known position is saved on the device; 3 is roughly 100 m. */
    SAVED_LOCATION_DECIMALS: 3,
};

/** Cloudflare's documented always-pass Turnstile site key; accepted only by the matching test secret. */
const TURNSTILE_TEST_SITE_KEY = '1x00000000000000000000AA';

/**
 * Turnstile site key for the feedback and crash-report forms. Falls back to the test key only in
 * development; a build without `VITE_TURNSTILE_SITE_KEY` gets `null` and the forms report feedback as unavailable.
 */
export const TURNSTILE_SITE_KEY: string | null =
    import.meta.env.VITE_TURNSTILE_SITE_KEY || (import.meta.env.DEV ? TURNSTILE_TEST_SITE_KEY : null);

/** Feedback message bounds; the backend rejects anything outside its own `API_LIMITS`, so keep them equal. */
export const FEEDBACK_LIMITS = {
    MESSAGE_MIN_CHARS: 5,
    MESSAGE_MAX_CHARS: 2000,
};

/**
 * Fetch options for polled realtime endpoints. The API's `stale-while-revalidate` would otherwise
 * let the browser answer each poll with the previous response, keeping the UI one poll behind.
 */
export const LIVE_FETCH_OPTIONS: RequestInit = { cache: 'no-store' };

export const ENRICHMENT_CONFIG = {
    /** A push patch older than this no longer overrides the fetched data, and is pruned. */
    SILENCE_TTL_MS: 90_000,
    /** Incoming patches are applied to the store in batches at this interval. */
    FLUSH_INTERVAL_MS: 500,
    /** How often patches older than SILENCE_TTL_MS are dropped. */
    PRUNE_INTERVAL_MS: 15_000,
    RECONNECT_BASE_MS: 1000,
    RECONNECT_MAX_MS: 30_000,
};
