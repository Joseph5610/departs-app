import type { BoardStop, Entrance, FavoriteLine, FavoriteStop, OpenedLine, PinnedStop, Platform, SearchHistoryBase, SearchHistoryItem, ShownHistoryItem, Station, Stop, StopLine, StopModel } from '@/types';
import { mapStable } from '@/lib/memoize';
import { servesMode } from './stations';
import { resolveStop } from './model';
import { indexStops, withoutTwins } from './twins';
import { SHARED_GROUND } from '@/config/map';

/** Whether a stop passes the map's stop-type filter; an empty filter passes every stop. */
const matchesStopTypeFilter = (stop: { lines: readonly StopLine[] }, stopTypeFilter: readonly string[]): boolean => {
    if (stopTypeFilter.length === 0) return true;
    return (stopTypeFilter.includes('metro') && servesMode(stop, 'metro')) || (stopTypeFilter.includes('train') && servesMode(stop, 'train'));
};

/** The stops the map draws: alight-only ones are left out, and with a stop-type filter so are entrances and stops of other modes. */
export const mapStopsOf = (model: StopModel | null | undefined, stopTypeFilter: readonly string[]): { stations: Station[]; platforms: Array<Platform | Entrance> } => {
    if (!model) return { stations: [], platforms: [] };
    const shown = <S extends Stop>(stop: S) => !stop.alightOnly && matchesStopTypeFilter(stop, stopTypeFilter);
    return {
        stations: model.stations.filter(shown),
        platforms: stopTypeFilter.length ? model.platforms.filter(shown) : [...model.platforms.filter(shown), ...model.entrances],
    };
};

/** Where the selected network's stops stand, for `withoutTwins` to leave another network's out of. */
const twinGrids = (own: { stations: readonly Station[]; platforms: ReadonlyArray<Platform | Entrance> }) => ({
    platforms: indexStops(own.platforms.filter(p => p.kind === 'platform'), SHARED_GROUND.TWIN_STOP_RADIUS_M),
    stations: indexStops(own.stations, SHARED_GROUND.TWIN_STATION_RADIUS_M),
});

/**
 * The stops the map draws: the selected network's, then each other network's where the selected one has none
 * on the same spot (`withoutTwins`).
 */
export const mapStopsWithOverlay = (model: StopModel | null, overlay: readonly StopModel[], stopTypeFilter: readonly string[]) => {
    const own = mapStopsOf(model, stopTypeFilter);
    if (overlay.length === 0) return own;
    const grids = twinGrids(own);
    const stations: Station[] = [...own.stations];
    const platforms: Array<Platform | Entrance> = [...own.platforms];
    for (const network of overlay) {
        const other = withoutTwins(mapStopsOf(network, stopTypeFilter), grids);
        stations.push(...other.stations);
        platforms.push(...other.platforms);
    }
    return { stations, platforms };
};

/** The stop each of `ids` opens, for the ids the stop model knows. */
export const boardsOf = (model: StopModel | null | undefined, ids: readonly string[]): ReadonlyMap<string, BoardStop> => {
    const boards = new Map<string, BoardStop>();
    if (!model) return boards;
    for (const id of ids) {
        const board = resolveStop(model, id);
        if (board) boards.set(id, board);
    }
    return boards;
};

/** Whether two pins are the same pin. */
export const isSameFavoriteStop = (a: FavoriteStop, b: FavoriteStop): boolean => a.stopId === b.stopId && a.city === b.city;

/** The stops pinned in `city`, in pin order. */
export const favoriteStopsIn = (favorites: readonly FavoriteStop[], city: string): FavoriteStop[] =>
    favorites.filter(f => f.city === city);

/** Each network the map draws with the ids of its own pins, for `favoriteMarks`: the selected city's and each neighbour's (`StopModel.city`). */
export const pinsByNetwork = (favorites: readonly FavoriteStop[], ownCity: string, own: StopModel | null, overlay: readonly StopModel[]) =>
    [own, ...overlay].map(model => ({ model, pinIds: favoriteStopsIn(favorites, model?.city ?? ownCity).map(f => f.stopId) }));

/**
 * The pinned stops the stop model knows, in pin order, each kept with its pins so unpinning and reordering
 * write those back; a stop pinned under several ids (an alias, a pre-stops.json PID id) is listed once, at its first pin.
 */
export const pinnedStops = (model: StopModel | null | undefined, pins: readonly FavoriteStop[]): PinnedStop[] => {
    if (!model) return [];
    const byBoard = new Map<string, PinnedStop>();
    for (const pin of pins) {
        const stop = resolveStop(model, pin.stopId);
        if (!stop) continue;
        const listed = byBoard.get(stop.id);
        if (listed) listed.pins.push(pin);
        else byBoard.set(stop.id, { pin, pins: [pin], stop });
    }
    return [...byBoard.values()];
};

/** The id links and favorites name `id`'s stop by; `id` itself when the model does not know it. */
export const canonicalStopId = (model: StopModel | null | undefined, id: string): string =>
    (model && resolveStop(model, id)?.id) ?? id;

/** Whether `id`, in whichever form it was saved (an alias, a pre-stops.json PID id), opens the stop `boardId` names. */
export const opensStop = (model: StopModel | null | undefined, id: string, boardId: string): boolean =>
    id === boardId || canonicalStopId(model, id) === boardId;

/** The pins that open `boardId`'s stop, whichever id they were pinned under. */
export const pinsOf = (model: StopModel | null | undefined, pins: readonly FavoriteStop[], boardId: string): FavoriteStop[] =>
    pins.filter(pin => opensStop(model, pin.stopId, boardId));

/**
 * The stop an opened trip's line is pinned at: the board it was opened from, else the departure's station.
 * A pin the line already has there, under the station or the platform, keeps its own id.
 */
export const pinStopOf = (model: StopModel | null | undefined, pins: readonly FavoriteLine[], city: string, opened: OpenedLine): string => {
    const stop = model?.byId.get(opened.stopId);
    const station = stop?.kind === 'platform' ? stop.station : canonicalStopId(model, opened.stopId);
    const places = opened.boardId ? [canonicalStopId(model, opened.boardId)] : [station, canonicalStopId(model, opened.stopId)];
    const pin = pins.find(p => p.city === city && p.line === opened.line && p.headsign === opened.headsign && places.some(id => opensStop(model, p.stopId, id)));
    return pin?.stopId ?? places[0];
};

/** The colour of `line` at this stop: a live `departure`'s own when given, else the stop list's, or undefined when neither has one. */
export const lineColorAt = (stop: { lines: readonly StopLine[] } | null | undefined, line: string, departure?: { route_color?: string | null }): string | undefined =>
    departure?.route_color || stop?.lines.find(l => l.name === line)?.route_color;

/** A search history entry for a stop picked in `city`. */
export const stopHistoryEntry = (stop: Stop, city: string): SearchHistoryBase => ({ type: 'stop', city_slug: city, stop_id: stop.id, stop_name: stop.name });

/** Search history as listed: each stop of `city` read from today's stop list (`model`), any other entry as stored. */
export const historyWithStops = (history: SearchHistoryItem[], model: StopModel | null, city: string): ShownHistoryItem[] =>
    mapStable(history, (item): ShownHistoryItem => {
        if (item.type !== 'stop' || !model || (item.city_slug ?? city) !== city) return item;
        const stop = resolveStop(model, item.stop_id);
        return stop ? { ...item, stop } : item;
    });

/**
 * The stops the search box finds: the selected network's stations and platforms, then each other
 * network's (each carrying its `city`) less those standing where the selected network has its own.
 */
export const searchableStops = (model: StopModel | null, overlay: readonly StopModel[]): Stop[] => {
    const own: Stop[] = model ? [...model.stations, ...model.platforms] : [];
    if (overlay.length === 0 || !model) return own;
    const grids = twinGrids(model);
    for (const network of overlay) {
        const other = withoutTwins(network, grids);
        own.push(...other.stations, ...other.platforms);
    }
    return own;
};
