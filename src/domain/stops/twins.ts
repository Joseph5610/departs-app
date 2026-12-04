import type { BoardStop, Platform, Station, StopModel, StopTimeFeature } from '@/types';
import { DEG } from '@/lib/geo';
import { nameKey } from '@shared/text';
import { EARTH_RADIUS_M } from '@shared/geo';

/** Grid cell for the twin lookup: a latitude degree is about this many metres. */
const METRES_PER_DEG_LAT = DEG * EARTH_RADIUS_M;

/** Name compared across networks, which punctuate and space stop names differently. */
export const stopNameKey = (name: string | undefined): string =>
    nameKey(name ?? '');

/** What the twin lookup reads of a stop. */
type Placed = { pos: [number, number]; name: string };

/** Stops bucketed on a grid of `radiusM` cells, so the stops near a point are the ones in its 9 cells. */
export interface StopGrid<T extends Placed = Placed> {
    radiusM: number;
    cells: Map<string, T[]>;
}

const cellOf = ([lng, lat]: [number, number], radiusM: number): [number, number] => {
    const step = radiusM / METRES_PER_DEG_LAT;
    return [Math.floor(lng / step), Math.floor(lat / step)];
};

export function indexStops<T extends Placed>(stops: readonly T[], radiusM: number): StopGrid<T> {
    const cells = new Map<string, T[]>();
    for (const f of stops) {
        const [x, y] = cellOf(f.pos, radiusM);
        const key = `${x}|${y}`;
        const bucket = cells.get(key);
        if (bucket) bucket.push(f);
        else cells.set(key, [f]);
    }
    return { radiusM, cells };
}

/** `indexStops` over the stops a rider can board at, leaving out alight-only ones. */
export const indexBoardable = <T extends Placed & { alightOnly?: boolean }>(stops: readonly T[], radiusM: number): StopGrid<T> =>
    indexStops(stops.filter(stop => !stop.alightOnly), radiusM);

/** The indexed stop nearest `point` within the grid's radius, optionally only one with the given name key. */
export function stopNear<T extends Placed>(grid: StopGrid<T>, point: [number, number], nameKey?: string): T | undefined {
    const [x, y] = cellOf(point, grid.radiusM);
    const kx = Math.cos(point[1] * DEG) * METRES_PER_DEG_LAT;
    let best: T | undefined;
    let bestSq = grid.radiusM ** 2;
    for (let dx = -1; dx <= 1; dx++) {
        for (let dy = -1; dy <= 1; dy++) {
            for (const f of grid.cells.get(`${x + dx}|${y + dy}`) ?? []) {
                if (nameKey !== undefined && stopNameKey(f.name) !== nameKey) continue;
                const [lng, lat] = f.pos;
                const ex = (lng - point[0]) * kx;
                const ey = (lat - point[1]) * METRES_PER_DEG_LAT;
                const dSq = ex * ex + ey * ey;
                if (dSq <= bestSq) { bestSq = dSq; best = f; }
            }
        }
    }
    return best;
}

/** What `withoutTwins` reads of another network's stops. */
interface NetworkStops<S extends Placed, P extends Placed> {
    stations: readonly S[];
    platforms: readonly P[];
}

/**
 * Another network's stops without those the selected network already draws at the same place: platforms
 * within `own.platforms`' radius, and stations of the same name nearby or sharing such a platform (one
 * place the networks name apart, `Nesovice,čerp.st.` and `Nesovice, čerpací stanice`). Keeps each list
 * itself when none of it is left out.
 */
export function withoutTwins<S extends Placed & { id: string }, P extends Placed & { kind: string; station: string }>(
    other: NetworkStops<S, P>,
    own: { stations: StopGrid; platforms: StopGrid },
): NetworkStops<S, P> {
    if (own.platforms.cells.size === 0 && own.stations.cells.size === 0) return other;
    const shared = new Set<string>();
    const platforms = other.platforms.filter(p => {
        if (!stopNear(own.platforms, p.pos)) return true;
        if (p.kind === 'platform') shared.add(p.station);
        return false;
    });
    const stations = other.stations.filter(s => !shared.has(s.id) && !stopNear(own.stations, s.pos, stopNameKey(s.name)));
    return {
        stations: stations.length === other.stations.length ? other.stations : stations,
        platforms: platforms.length === other.platforms.length ? other.platforms : platforms,
    };
}

/**
 * The other network's stop at the place of `board`, as `withoutTwins` tells it: for a platform, the platform
 * on it; for a station, the station of a platform on one of its own, else a station of the same name nearby.
 */
export function stopTwin(board: BoardStop, platforms: StopGrid<Platform>, stations: StopGrid<Station>): { id: string; city?: string } | undefined {
    if (board.kind === 'platform') return stopNear(platforms, board.pos);
    for (const own of board.platforms) {
        const twin = stopNear(platforms, own.pos);
        if (twin) return { id: twin.station, city: twin.city };
    }
    return stopNear(stations, board.pos, stopNameKey(board.name));
}

/**
 * The stop whose board a timeline stop opens: itself; for an arrival-only platform (a terminus) its station;
 * where that has no departures either, or the stop list lacks the stop, the nearby same-named station or
 * platform that has departures.
 */
export function boardableStopId(stop: StopTimeFeature, model: StopModel | null, stations: StopGrid<{ id: string } & Placed>, platforms: StopGrid<{ id: string } & Placed>): string {
    const stopId = String(stop.properties.stop_id);
    const known = model?.byId.get(stopId);
    if (known && !known.alightOnly) return known.id;
    const station = known?.kind === 'platform' ? model?.stationsById.get(known.station) : undefined;
    if (station && !station.alightOnly) return station.id;
    const coordinates = stop.geometry?.coordinates;
    const point: [number, number] | undefined = coordinates ? [coordinates[0], coordinates[1]] : known?.pos;
    const nameKey = stopNameKey(stop.properties.stop_name);
    const boardable = point && (stopNear(stations, point, nameKey) ?? stopNear(platforms, point, nameKey));
    return boardable ? boardable.id : known?.id ?? stopId;
}

/** Each of `platforms` with the other network's platform standing on it (within the grid's radius), where one does. */
export function platformTwins(platforms: readonly Platform[], grid: StopGrid<Platform>): Array<readonly [Platform, Platform]> {
    return platforms.flatMap(own => {
        const twin = stopNear(grid, own.pos);
        return twin ? [[own, twin] as const] : [];
    });
}
