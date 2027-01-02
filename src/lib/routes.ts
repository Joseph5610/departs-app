import { DEFAULT_CITY_SLUG, FRONTEND_CITIES_CONFIG } from '@/config/cities';

const enc = encodeURIComponent;

/** Route patterns matched by `useRouteParams`; `paths` builds URLs of the same shapes. */
export const ROUTE_PATTERNS = {
    tripVehicle: '/:city/trip/:tripId/:vehicleId',
    trip: '/:city/trip/:tripId',
    stop: '/:city/stop/:stopId',
    pos: '/:city/pos/:posId',
    stats: '/:city/stats',
    favorites: '/:city/favorites',
    city: '/:city',
} as const;

export const paths = {
    city: (city: string) => `/${city}`,
    stop: (city: string, stopId: string) => `/${city}/stop/${enc(stopId)}`,
    pos: (city: string, posId: string) => `/${city}/pos/${enc(posId)}`,
    trip: (city: string, tripId: string, vehicleId?: string | null) =>
        vehicleId && vehicleId !== tripId
            ? `/${city}/trip/${enc(tripId)}/${enc(vehicleId)}`
            : `/${city}/trip/${enc(tripId)}`,
    stats: (city: string) => `/${city}/stats`,
    favorites: (city: string) => `/${city}/favorites`,
    board: (city: string, stopId: string, walkMins?: number) =>
        `/${city}/board/${enc(stopId)}${walkMins ? `?walk=${walkMins}` : ''}`,
    privacy: '/privacy',
    terms: '/terms',
    licenses: '/licenses',
};

/** The board URL's `?walk=` minutes as `paths.board` writes them; NaN or 0 when missing or malformed. */
export const boardWalkParam = (search: string): number => Number(new URLSearchParams(search).get('walk'));

/** The full-screen departure board; outside the map, so not in ROUTE_PATTERNS. */
export const BOARD_ROUTE = '/:city/board/:stopId';

type RouteParams = Partial<Record<RouteParamKey, string>>;

const PARAM_KEYS = ['city', 'stopId', 'posId', 'tripId', 'vehicleId'] as const;
type RouteParamKey = typeof PARAM_KEYS[number];
const isParamKey = (key: string): key is RouteParamKey => PARAM_KEYS.some(param => param === key);

/** A pattern compiled like wouter does: case-insensitive, one segment per param, optional trailing slash. */
const compileRoute = (pattern: string) => {
    const keys: (RouteParamKey | null)[] = [];
    const source = pattern.replace(/:([a-zA-Z]+)/g, (_, key: string) => {
        keys.push(isParamKey(key) ? key : null);
        return '([^/]+?)';
    });
    return { regex: new RegExp(`^${source}/?$`, 'i'), keys };
};

const COMPILED_ROUTES = Object.values(ROUTE_PATTERNS).map(compileRoute);
const COMPILED_BOARD = compileRoute(BOARD_ROUTE);

/**
 * Params of the first route matching `pathname`, in ROUTE_PATTERNS order. For code outside React,
 * such as crash reports, which must not depend on the router still working.
 */
export function matchRoutePath(pathname: string): RouteParams {
    for (const { regex, keys } of COMPILED_ROUTES) {
        const match = regex.exec(pathname);
        if (!match) continue;
        const params: RouteParams = {};
        keys.forEach((key, i) => { if (key) params[key] = decodeRouteParam(match[i + 1]); });
        return params;
    }
    return {};
}

/** The city of the stop or trip `pathname` opens, on the map or as a full-screen board; null for any other page. */
export function detailCityOf(pathname: string): string | null {
    const board = COMPILED_BOARD.regex.exec(pathname);
    if (board) return decodeRouteParam(board[1]).toLowerCase();
    const { city, stopId, tripId } = matchRoutePath(pathname);
    return city && (stopId || tripId) ? city : null;
}

/**
 * Decodes a route param. wouter has already applied `decodeURI`, which leaves reserved characters
 * such as `%2F` encoded, so a second pass is needed; it must not throw when the ID contains a bare `%`.
 */
export function decodeRouteParam(value: string): string {
    try {
        return decodeURIComponent(value);
    } catch {
        return value;
    }
}

/** `pathname` moved to another city: its first segment replaced, the rest (`/stop/123`) kept. */
export function withCitySegment(pathname: string, citySlug: string): string {
    const parts = pathname.split('/').filter(Boolean);
    if (parts.length > 0) parts[0] = citySlug;
    else parts.push(citySlug);
    return `/${parts.join('/')}`;
}

/**
 * `pathname` as it reads with `region` selected: `/` for the default region's map, the region's own page where another
 * region's was open. A stop or trip keeps the network it is in, and `/` stands for whichever region is selected.
 */
export function regionPath(pathname: string, region: string): string {
    const { city, posId } = matchRoutePath(pathname);
    if (!city) return pathname;
    const isKnown = !!FRONTEND_CITIES_CONFIG[city];
    const isOtherRegion = city !== region && !detailCityOf(pathname);
    // Another region has no such point of sale.
    const path = !isKnown || (isOtherRegion && posId) ? paths.city(region) : isOtherRegion ? withCitySegment(pathname, region) : pathname;
    return path.replace(/\/$/, '') === paths.city(DEFAULT_CITY_SLUG) ? '/' : path;
}
