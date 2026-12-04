import type { RouteInfo, RouteType } from '@/types';
import { routeJoinKey } from './routeType';
import type { RouteLookup } from './metadata';

/**
 * The route of an entry in `routes.json`: by its `route_id` where the API sends one, else by its `type|name`
 * join key. A miss leaves the caller's `route_color` untouched. Keyed on type too: a line number can be
 * reused across modes (DÚK trolleybus 70 vs bus 70).
 */
export const brandFrom = (
    name: string | undefined,
    type: RouteType | undefined,
    byShortName: RouteLookup,
    routeId?: string,
    byId?: ReadonlyMap<string, RouteInfo>,
): RouteInfo | undefined =>
    (routeId ? byId?.get(routeId) : undefined) ?? (name ? byShortName.get(routeJoinKey(type, name)) : undefined);

/**
 * Line, type and colour by `route_id` (GTFS, which sends no name/type) when present, else by name
 * (Golemio). A `route_id` miss still fills line/type from the backend's value or the bare id;
 * undefined means nothing to add.
 */
const resolveLineType = (
    routeId: string | undefined,
    line: string | undefined,
    type: RouteType | undefined,
    byId: Map<string, RouteInfo>,
    byShortName: RouteLookup,
): { line: string; type: RouteType; route_color?: string } | undefined => {
    if (routeId) {
        const route = byId.get(routeId);
        return route
            ? { line: route.name, type: route.type, route_color: route.route_color }
            : { line: line ?? routeId, type: type ?? 'unknown' };
    }
    const route = brandFrom(line, type, byShortName);
    return route ? { line: line ?? route.name, type: type ?? route.type, route_color: route.route_color } : undefined;
};

interface BrandableLine {
    route_id?: string;
    line?: string;
    type?: RouteType;
    route_color?: string;
}

/** The line an onward trip shows: its resolved name, else the raw route id GTFS sent. */
export const lineLabel = (entry: { line?: string; route_id?: string }): string => entry.line ?? entry.route_id ?? '';

/** A connection or continuation branded from the routes join; the entry itself when nothing resolves. */
export const withLineBranding = <T extends BrandableLine>(entry: T, byId: Map<string, RouteInfo>, byShortName: RouteLookup): T => {
    const routed = resolveLineType(entry.route_id, entry.line, entry.type, byId, byShortName);
    return routed ? { ...entry, line: routed.line, type: routed.type, route_color: routed.route_color } : entry;
};
