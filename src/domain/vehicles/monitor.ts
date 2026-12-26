import type { VehicleCollection, VehicleProperties } from '@/types';
import { routeTypeRank } from '@/domain/routes';
import { vehicleDisplayNumber } from './search';

export interface EnrichedVehicleItem {
    id: string;
    vehicleId?: string;
    gtfsTripId?: string;
    line: string;
    routeType: string;
    routeColor: string;
    delay: number | null;
    /** The neighbouring network it opens in; undefined for the selected region's. */
    city?: string;
}

type MonitorSort = 'line' | 'delay' | 'registration';

export interface MonitorOptions {
    searchQuery: string;
    modeFilter: string;
    sortBy?: MonitorSort;
}

const toItem = (p: VehicleProperties): EnrichedVehicleItem => {
    const vehicleId = p.vehicle_id || undefined;
    const id = vehicleId && p.gtfs_trip_id ? `${vehicleId}-${p.gtfs_trip_id}` : (vehicleId || p.gtfs_trip_id || `${p.route_short_name}_${p.bearing}`);
    return {
        // Two networks can number their vehicles and trips alike.
        id: p.city_slug ? `${p.city_slug}:${id}` : id,
        vehicleId,
        gtfsTripId: p.gtfs_trip_id || '',
        line: String(p.route_short_name || ''),
        routeType: p.route_type,
        routeColor: p.route_color || '',
        delay: typeof p.delay === 'number' ? p.delay : null,
        city: p.city_slug,
    };
};

/** Line numbers numerically where both are numbers ("9" before "22"), otherwise naturally. */
const byLine = (a: EnrichedVehicleItem, b: EnrichedVehicleItem) => {
    const lineA = parseInt(a.line, 10);
    const lineB = parseInt(b.line, 10);
    if (!isNaN(lineA) && !isNaN(lineB) && lineA !== lineB) return lineA - lineB;
    return a.line.localeCompare(b.line, undefined, { numeric: true });
};

const COMPARATORS: Record<MonitorSort, (a: EnrichedVehicleItem, b: EnrichedVehicleItem) => number> = {
    line: byLine,
    delay: (a, b) => (b.delay || 0) - (a.delay || 0),
    registration: (a, b) => (a.vehicleId || '').localeCompare(b.vehicleId || ''),
};

/** How well a vehicle answers a query, best first: its line, a longer line, its number, a longer number; null when neither its line nor its number holds it. */
const matchRank = (item: EnrichedVehicleItem, q: string): number | null => {
    const line = item.line.toLowerCase();
    const number = item.vehicleId ? vehicleDisplayNumber(item.vehicleId).toLowerCase() : '';
    const rank = [line === q, line.startsWith(q), number === q, number.startsWith(q), line.includes(q) || number.includes(q)].indexOf(true);
    return rank < 0 ? null : rank;
};

/** The vehicles as list rows, filtered by mode, searched by line and number, and sorted; `totalCount` and `modeCounts` cover them all. */
export const monitorVehicles = (
    vehiclesCollection: VehicleCollection | null,
    { searchQuery, modeFilter, sortBy = 'line' }: MonitorOptions,
) => {
    const modeCounts: Record<string, number> = {};
    const items = (vehiclesCollection?.features ?? []).map(({ properties }) => {
        modeCounts[properties.route_type] = (modeCounts[properties.route_type] || 0) + 1;
        return toItem(properties);
    });

    const q = searchQuery.trim().toLowerCase();
    // A mode picked in one network may not run in the next one.
    const activeMode = modeCounts[modeFilter] ? modeFilter : 'all';
    const ofMode = items.filter(item => activeMode === 'all' || item.routeType === activeMode).sort(COMPARATORS[sortBy]);
    const shown = !q ? ofMode : ofMode
        .flatMap(item => {
            const rank = matchRank(item, q);
            return rank === null ? [] : [{ item, rank }];
        })
        .sort((a, b) => a.rank - b.rank)
        .map(({ item }) => item);

    return { items: shown, totalCount: items.length, modeCounts, activeMode };
};

/** The modes to filter the list by: those its vehicles run, in ROUTE_TYPE_ORDER. */
export const vehicleModesOf = (modeCounts: Record<string, number>): string[] =>
    Object.keys(modeCounts).sort((a, b) => routeTypeRank(a) - routeTypeRank(b));
