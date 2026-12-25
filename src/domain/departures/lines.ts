import type { LineRules } from '@/config/cities';
import { ROUTE_TYPE_ORDER, TRANSFER_HOLD_MIN_S } from '@/config/transit';
import { lineLabel, routeJoinKey, routeTypeRank, type RouteLookup } from '@/domain/routes';
import type { Departure, DepartureFeeder, RouteType } from '@/types';

export interface LineChip {
    name: string;
    type: RouteType;
    route_color: string;
    night?: boolean;
    /** The neighbouring network running it, on a board showing two (`Departure.city`). */
    city?: string;
}

/** The neighbouring network whose line a departure shows under; undefined for the board's own lines, those both networks run included. */
export const lineCityOf = (dep: Pick<Departure, 'city' | 'networks'>): string | undefined => (dep.networks && dep.networks.length > 1 ? undefined : dep.city);

/** The line filter's value for a line: its name, prefixed with a neighbouring network's slug, so two networks' `4` filter apart. */
export const lineFilterKey = (line: string, city?: string): string => (city ? `${city}:${line}` : line);

/** The line name a filter value names, for showing it. */
export const lineOfFilter = (key: string): string => key.slice(key.indexOf(':') + 1);

/**
 * A stop's line filter chips, one per line name and network: metro, then trains (by type or the city's train
 * prefixes), then the other modes in mode order with night lines after the day lines of their mode.
 */
export const lineChips = <T extends LineChip>(lines: T[], rules: LineRules): T[] => {
    const seen = new Set<string>();
    const unique = lines.filter(line => {
        const key = lineFilterKey(line.name, line.city);
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
    });

    const groupOf = (line: LineChip) => {
        const name = line.name.toUpperCase();
        if (line.type === 'metro') return routeTypeRank('metro');
        if (line.type === 'train' || rules.trainLinePrefixes.some(prefix => name.startsWith(prefix))) return routeTypeRank('train');
        const rank = routeTypeRank(line.type);
        return line.night ? rank + ROUTE_TYPE_ORDER.length + 1 : rank;
    };

    return unique.sort((a, b) => {
        const groupA = groupOf(a);
        const groupB = groupOf(b);
        if (groupA !== groupB) return groupA - groupB;
        return a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' });
    });
};

/**
 * A board's departures as line chips, each night line flagged as its network's routes file marks it
 * (`routesOf`, by a neighbour's slug or undefined for the board's own).
 */
export const departureLines = (departures: readonly Departure[], routesOf: (city?: string) => RouteLookup): LineChip[] =>
    departures.map(dep => ({
        name: dep.line,
        type: dep.type,
        route_color: dep.route_color ?? '',
        night: routesOf(dep.city).get(routeJoinKey(dep.type, dep.line))?.night,
        ...(lineCityOf(dep) ? { city: lineCityOf(dep) } : {}),
    }));

/** `[line, colour]` per distinct line name, in first-seen order. */
export const distinctLines = (items: ReadonlyArray<{ line?: string; route_id?: string; route_color?: string }>): Array<[string, string]> => {
    const byName = new Map<string, string>();
    for (const item of items) {
        const line = lineLabel(item);
        if (!byName.has(line)) byName.set(line, item.route_color ?? '');
    }
    return [...byName];
};

export interface FeederSummary {
    /** Lines the departure will not wait for. */
    missed: string[];
    /** The feeder holding the departure longest, when it holds it at least a minute. */
    held: DepartureFeeder | null;
    heldMinutes: number;
}

export const summarizeFeeders = (feeders: DepartureFeeder[]): FeederSummary => {
    const missed: string[] = [];
    let held: DepartureFeeder | null = null;
    for (const f of feeders) {
        if (f.will_miss) missed.push(f.line);
        else if (typeof f.hold_s === 'number' && f.hold_s >= TRANSFER_HOLD_MIN_S && (!held || f.hold_s > (held.hold_s ?? 0))) held = f;
    }
    return { missed, held, heldMinutes: held ? Math.round((held.hold_s ?? 0) / 60) : 0 };
};
