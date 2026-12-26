import { LINE_SEARCH } from '@/config/search';
import type { RouteInfo, ShownHistoryItem } from '@/types';

/** What a line badge needs of a route: `routes.json` by upper-cased line name (`RouteMetadata.byName`). */
export type LineMetadata = Pick<RouteInfo, 'route_color' | 'type'>;

/** A line as a badge draws it. */
export type LineBadgeData = { name: string; type: string; route_color?: string };

/**
 * The lines a search query names, or null when it isn't a line query. Comma-separated tokens form
 * one multi-line filter. A token counts when the city runs that line, or, until the city's lines
 * have loaded, when it has the generic line shape.
 */
function parseLineQuery(query: string, knownLines: ReadonlyMap<string, LineMetadata>): string[] | null {
    const tokens = query.split(',').map(s => s.trim().toUpperCase()).filter(s => s.length > 0);
    if (tokens.length === 0) return null;
    const isLine = knownLines.size > 0
        ? (name: string) => knownLines.has(name)
        : (name: string) => LINE_SEARCH.GENERIC_LINE_SHAPE.test(name);
    return tokens.every(isLine) ? tokens : null;
}

/**
 * Returns the i18n translation key for a given route type slug.
 */
export const getRouteTypeI18nKey = (type: string | undefined | null): string => {
    return type ? `settings.vehicleTypes.${type}` : '';
};

/** Badges for the named lines, coloured from the city's line metadata; a line it doesn't know shows as a bus. */
export const lineBadges = (names: readonly string[], metaMap: ReadonlyMap<string, LineMetadata>): LineBadgeData[] =>
    names.map(name => {
        const meta = metaMap.get(name.toUpperCase());
        return { name, type: meta?.type || 'bus', route_color: meta?.route_color };
    });

/** The line badges of a recent search: a stop's lines, or the lines it filtered, by `routes` of its own city. */
export const historyItemLines = (item: ShownHistoryItem, routes: ReadonlyMap<string, LineMetadata>): LineBadgeData[] | undefined =>
    item.type === 'stop' ? item.stop?.lines :
    item.type === 'line' ? lineBadges(item.lines, routes) :
    undefined;

/** A network's lines by upper-cased name. */
interface NetworkLines {
    city: string;
    lines: ReadonlyMap<string, LineMetadata>;
    /** The map shows more than its edge (`prominentNetworks`), so its lines are worth naming beside another network's. */
    isProminent: boolean;
}

export interface FoundLines {
    names: string[];
    badges: LineBadgeData[];
    /** The one neighbour that runs them, when the selected region doesn't; undefined for the region's own. */
    city?: string;
    /** The other prominent networks with lines of these names, which the filter shows as well. */
    alsoIn: string[];
}

/**
 * The lines a query names (`parseLineQuery`) in the selected region, else in one of the neighbours in view, badged by the
 * network that has them. The filter goes by name, so it shows every network's: `alsoIn` names the others.
 */
export function findLines(query: string, own: ReadonlyMap<string, LineMetadata>, neighbours: readonly NetworkLines[]): FoundLines | null {
    // A network still loading knows no lines; its generic guess would claim any number.
    const running = neighbours.filter(({ lines }) => lines.size > 0 && parseLineQuery(query, lines));
    const prominent = (networks: readonly NetworkLines[]) => networks.filter(n => n.isProminent).map(n => n.city);
    const names = parseLineQuery(query, own);
    if (names) return { names, badges: lineBadges(names, own), alsoIn: prominent(running) };
    const [first, ...others] = running;
    const theirs = first && parseLineQuery(query, first.lines);
    return theirs ? { names: theirs, badges: lineBadges(theirs, first.lines), city: first.city, alsoIn: prominent(others) } : null;
}
