import type { RouteType } from '@/types';
import { isRouteType } from './routeType';

/** A network's colour for every mode: the ones it publishes over `defaults`, a key naming no mode ignored. */
export const networkModeColors = (defaults: Readonly<Record<RouteType, string>>, published: Readonly<Record<string, string>> | undefined): Readonly<Record<RouteType, string>> => {
    if (!published) return defaults;
    const colors = { ...defaults };
    for (const [mode, color] of Object.entries(published)) if (isRouteType(mode)) colors[mode] = color;
    return colors;
};
