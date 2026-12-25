import type { StopLine, Departure, FavoriteLine, RouteType } from '@/types';
import { DEPARTURES_CONFIG } from '@/config/transit';
import { routeTypeRank } from '@/domain/routes/routeType';
import { lineCityOf, lineFilterKey } from './lines';
import { boardingKey } from './platforms';
import { getOrCreate, mapStable } from '@/lib/memoize';

interface DepartureSubGroup {
    groupId: string;
    headsign: string;
    departures: Departure[];
    firstTime: number;
}

export interface DepartureLineGroup {
    lineGroupId: string;
    line: string | number;
    type: RouteType;
    /** The neighbouring network the line belongs to, on a board showing two (`Departure.city`). */
    city?: string;
    /** The networks running the line, on a board two share (`Departure.networks`). */
    networks?: string[];
    subGroups: DepartureSubGroup[];
    firstTime: number;
}

const soonest = (departures: Departure[]) => Math.min(...departures.map(d => Date.parse(d.timestamp)));

/** One line's departures merged across direction ids that share a headsign. */
interface Direction {
    ids: string[];
    byHeadsign: Map<string, Departure[]>;
}

/** Feeds sometimes flip direction_id within one headsign, so a direction joins the first one sharing any of its headsigns. */
const mergeDirections = (directions: Map<string, Map<string, Departure[]>>): Direction[] => {
    const merged: Direction[] = [];
    const byHeadsign = new Map<string, Direction>();
    for (const [directionId, headsigns] of directions) {
        let target: Direction | undefined;
        for (const headsign of headsigns.keys()) {
            target = byHeadsign.get(headsign);
            if (target) break;
        }
        if (!target) merged.push(target = { ids: [], byHeadsign: new Map() });
        target.ids.push(directionId);
        for (const [headsign, deps] of headsigns) {
            getOrCreate(target.byHeadsign, headsign, (): Departure[] => []).push(...deps);
            byHeadsign.set(headsign, target);
        }
    }
    return merged;
};

const byFirstTime = (a: { firstTime: number }, b: { firstTime: number }) => a.firstTime - b.firstTime;

const toLineGroup = (line: string, { ids, byHeadsign }: Direction): DepartureLineGroup => {
    const lineGroupId = `${line}-${ids.join('_')}`;
    const subGroups = [...byHeadsign]
        .map(([headsign, deps]): DepartureSubGroup => ({
            groupId: `${lineGroupId}-${headsign}`,
            headsign,
            departures: deps.sort((a, b) => Date.parse(a.scheduled) - Date.parse(b.scheduled)),
            firstTime: soonest(deps),
        }))
        .sort(byFirstTime);
    const first = subGroups[0].departures[0];
    const city = lineCityOf(first);
    // A line of one network may still have a trip the other lists under another name.
    const networks = subGroups.flatMap(sub => sub.departures).reduce<string[] | undefined>((most, dep) => ((dep.networks?.length ?? 0) > (most?.length ?? 0) ? dep.networks : most), undefined);
    return { lineGroupId, line: first.line, type: first.type, ...(city ? { city } : {}), ...(networks ? { networks } : {}), subGroups, firstTime: subGroups[0].firstTime };
};

const byModeThenLine = (a: DepartureLineGroup, b: DepartureLineGroup) => {
    const rankDiff = routeTypeRank(a.type) - routeTypeRank(b.type);
    if (rankDiff !== 0) return rankDiff;
    const lineA = String(a.line);
    const lineB = String(b.line);
    if (lineA !== lineB) return lineA.localeCompare(lineB, undefined, { numeric: true, sensitivity: 'base' });
    return a.firstTime - b.firstTime;
};

/**
 * The board's rows: per line, one group per direction (metro A/B/C directions are distinct), each split
 * by headsign. Sorted by mode then line number, or by the soonest departure.
 */
export const groupDepartures = (departures: Departure[], departureSort: 'line' | 'departure'): DepartureLineGroup[] => {
    const byLine = new Map<string, Map<string, Map<string, Departure[]>>>();
    for (const dep of departures) {
        // Two networks at one stop may each run a line `4` of their own; each keeps its rows.
        const line = lineFilterKey(String(dep.line).toUpperCase(), lineCityOf(dep));
        const directions = getOrCreate(byLine, line, () => new Map<string, Map<string, Departure[]>>());
        const headsigns = getOrCreate(directions, String(dep.directionId ?? ''), () => new Map<string, Departure[]>());
        getOrCreate(headsigns, dep.headsign, (): Departure[] => []).push(dep);
    }
    const groups = [...byLine].flatMap(([line, directions]) => mergeDirections(directions).map(direction => toLineGroup(line, direction)));
    return groups.sort(departureSort === 'line' ? byModeThenLine : byFirstTime);
};

/**
 * One platform's rows on a station board, named by its code (`platform`) or, without one, by the
 * direction it serves; both null for departures whose platform is unknown. `key` is its `boardingKey`.
 */
export interface PlatformSection {
    key: string;
    platform: string | null;
    direction: string | null;
    /** A metro line's section: each line numbers its own tracks, so its directions share one section. */
    metroLine: string | null;
    /** The metro line's colour, for its header badge. */
    metroColor: string | null;
    groups: DepartureLineGroup[];
}

/** The section a departure belongs to: its metro line, else its platform (`boardingKey`). */
const sectionKey = (dep: Departure) => dep.type === 'metro' ? `metro:${String(dep.line).toUpperCase()}` : boardingKey(dep);

/**
 * A station board's rows split by the platform each departure leaves from: metro lines first, one section
 * each, then coded platforms in natural order (`2` before `10`, `A` before `B`), then those named by
 * direction, unknown ones last; each sorted as the board is, favourite directions (`favorites`) first. Platforms serving one direction share a section. A row split across platforms gets a
 * `groupId` per platform, so each part expands on its own.
 */
export const platformSections = (groups: DepartureLineGroup[], departureSort: 'line' | 'departure', favorites: ReadonlySet<string> = new Set()): PlatformSection[] => {
    const byPlatform = new Map<string, DepartureLineGroup[]>();
    for (const group of groups) {
        const subsByPlatform = new Map<string, DepartureSubGroup[]>();
        for (const sub of group.subGroups) {
            const depsByPlatform = new Map<string, Departure[]>();
            for (const dep of sub.departures) getOrCreate(depsByPlatform, sectionKey(dep), (): Departure[] => []).push(dep);
            for (const [platform, departures] of depsByPlatform) {
                const part = depsByPlatform.size === 1 ? sub : { ...sub, groupId: `${sub.groupId}@${platform}`, departures, firstTime: soonest(departures) };
                getOrCreate(subsByPlatform, platform, (): DepartureSubGroup[] => []).push(part);
            }
        }
        for (const [platform, subGroups] of subsByPlatform) {
            const part = subsByPlatform.size === 1 ? group : { ...group, subGroups: [...subGroups].sort(byFirstTime), firstTime: Math.min(...subGroups.map(s => s.firstTime)) };
            getOrCreate(byPlatform, platform, (): DepartureLineGroup[] => []).push(part);
        }
    }
    const sections = [...byPlatform].flatMap(([key, groups]): PlatformSection[] => {
        const dep = groups[0]?.subGroups[0]?.departures[0];
        if (!dep) return [];
        const sorted = favoritesFirst(groups.sort(departureSort === 'line' ? byModeThenLine : byFirstTime), favorites);
        if (dep.type === 'metro') return [{ key, platform: null, direction: null, metroLine: String(dep.line).toUpperCase(), metroColor: dep.route_color ?? null, groups: sorted }];
        return [{ key, platform: dep.platform ?? null, direction: dep.platform ? null : dep.platformDirection ?? null, metroLine: null, metroColor: null, groups: sorted }];
    });
    const rank = (s: PlatformSection) => (s.metroLine ? 0 : s.platform ? 1 : s.direction ? 2 : 3);
    const label = (s: PlatformSection) => s.metroLine ?? s.platform ?? s.direction ?? '';
    return sections.sort((a, b) => rank(a) - rank(b) || label(a).localeCompare(label(b), undefined, { numeric: true }));
};

/** A station board's platform sections, or null when no departure names its platform and the board stays one list. */
export const stationBoardSections = (groups: DepartureLineGroup[], departureSort: 'line' | 'departure', favorites?: ReadonlySet<string>): PlatformSection[] | null => {
    const sections = platformSections(groups, departureSort, favorites);
    return sections.some(section => section.key) ? sections : null;
};

/** The rows a platform section shows before "more": its first `limit` lines. `hidden` counts the rest. */
export const sectionPreview = (groups: DepartureLineGroup[], limit: number): { shown: DepartureLineGroup[]; hidden: number } =>
    groups.length <= limit ? { shown: groups, hidden: 0 } : { shown: groups.slice(0, limit), hidden: groups.length - limit };

/** The id a platform section's "more lines" is opened under, beside the line groups' ids. */
export const sectionGroupId = (key: string) => `section:${key}`;

/** Sections whose folded lines (past `limit`) hold one of `tripIds`, by `sectionGroupId`, so the board can open them. */
export const sectionsHidingTrips = (sections: readonly PlatformSection[], limit: number, tripIds: ReadonlySet<string>): string[] =>
    sections
        .filter(section => section.groups.slice(limit).some(g => g.subGroups.some(s => s.departures.some(d => holdsTrip(d, tripIds)))))
        .map(section => sectionGroupId(section.key));

/** Whether `dep` is one of the marked trips (viewed, ridden or followed), which must never be folded away. */
const holdsTrip = (dep: Departure, tripIds: ReadonlySet<string>) => !!dep.tripId && tripIds.has(dep.tripId);

export const favoriteKey = (line: string | number, headsign: string) => `${String(line).toUpperCase()}|${headsign}`;

/** Favourite line directions first, keeping the chosen sort within each part; inside a line, its favourite direction leads. */
export const favoritesFirst = (groups: DepartureLineGroup[], favorites: ReadonlySet<string>): DepartureLineGroup[] => {
    if (favorites.size === 0) return groups;
    const pinned: DepartureLineGroup[] = [];
    const rest: DepartureLineGroup[] = [];
    for (const group of groups) {
        const favSubs: DepartureSubGroup[] = [];
        const otherSubs: DepartureSubGroup[] = [];
        for (const sub of group.subGroups) {
            // A pinned line is the selected network's; a neighbour's line of its name and headsign is not it.
            (!group.city && favorites.has(favoriteKey(group.line, sub.headsign)) ? favSubs : otherSubs).push(sub);
        }
        if (favSubs.length === 0) rest.push(group);
        else pinned.push({ ...group, subGroups: [...favSubs, ...otherSubs] });
    }
    return pinned.length > 0 ? [...pinned, ...rest] : groups;
};

export const isSameFavoriteLine = (a: FavoriteLine, b: FavoriteLine): boolean =>
    a.city === b.city && a.stopId === b.stopId && a.line === b.line && a.headsign === b.headsign;

/**
 * `all` with the pins in `shown` put in `shown`'s order, each into a slot one of them held, so pins the
 * panel does not show (another city's) keep their places; `all` itself when the order is unchanged.
 */
export const reorderShown = <T>(all: T[], shown: readonly T[]): T[] => {
    const shownSet = new Set(shown);
    let next = 0;
    return mapStable(all, item => (shownSet.has(item) && next < shown.length ? shown[next++] : item));
};

/** `shown` with `item` moved `delta` places, kept within the list; `shown` itself when it cannot move. */
export const moveShown = <T>(shown: readonly T[], item: T, delta: number): readonly T[] => {
    const from = shown.indexOf(item);
    const to = Math.min(Math.max(from + delta, 0), shown.length - 1);
    if (from === -1 || to === from) return shown;
    const next = shown.filter(other => other !== item);
    next.splice(to, 0, item);
    return next;
};

/** `list` with each removed `{ item, index }` put back where it stood, skipping any pinned again since; `list` itself when nothing is missing. */
export const restoreAt = <T>(list: readonly T[], removed: readonly { item: T; index: number }[], isSame: (a: T, b: T) => boolean): readonly T[] => {
    const missing = removed.filter(({ item }) => !list.some(other => isSame(other, item))).sort((a, b) => a.index - b.index);
    if (missing.length === 0) return list;
    const next = [...list];
    for (const { item, index } of missing) next.splice(Math.min(index, next.length), 0, item);
    return next;
};

/** The lines pinned in one city, in pin order. */
export const favoriteLinesIn = (favorites: FavoriteLine[], city: string): FavoriteLine[] =>
    favorites.filter(fav => fav.city === city);

/** Pinned lines grouped by their stop, stops in the order their first line is pinned, lines in pin order. */
export const favoriteLinesByStop = (lines: readonly FavoriteLine[]): { stopId: string; lines: FavoriteLine[] }[] => {
    const groups = new Map<string, FavoriteLine[]>();
    for (const fav of lines) {
        const group = groups.get(fav.stopId);
        if (group) group.push(fav);
        else groups.set(fav.stopId, [fav]);
    }
    return [...groups].map(([stopId, grouped]) => ({ stopId, lines: grouped }));
};

/** The pinned lines in stop-group order, `stopIds` giving the groups' order and `lines` replacing the lines of `stopId`, if given. */
export const lineGroupsInOrder = (
    groups: readonly { stopId: string; lines: FavoriteLine[] }[],
    stopIds: readonly string[],
    replace?: { stopId: string; lines: readonly FavoriteLine[] },
): FavoriteLine[] => {
    const byStop = new Map(groups.map(group => [group.stopId, group.lines as readonly FavoriteLine[]]));
    if (replace) byStop.set(replace.stopId, replace.lines);
    return stopIds.flatMap(id => byStop.get(id) ?? []);
};

/** What the favourites panel lists: the open tab's pins, the other tab's none. */
export const favoritesView = <S>(lines: FavoriteLine[], stops: S[], tab: 'lines' | 'stops') => ({
    lines: tab === 'lines' ? lines : [],
    stops: tab === 'stops' ? stops : [],
});

/** The tab the panel opens on: the stored one, unless it is empty and the other is not. */
export const openingFavoritesTab = (tab: 'lines' | 'stops', lineCount: number, stopCount: number): 'lines' | 'stops' => {
    if (tab === 'lines' && lineCount === 0 && stopCount > 0) return 'stops';
    if (tab === 'stops' && stopCount === 0 && lineCount > 0) return 'lines';
    return tab;
};

/** `favoriteKey`s of the lines pinned at one stop of one city, `opens` telling whether a pin's stop id names it. */
export const favoriteKeysAt = (favorites: FavoriteLine[], city: string, opens: (stopId: string) => boolean): string[] =>
    favorites.filter(fav => fav.city === city && opens(fav.stopId)).map(fav => favoriteKey(fav.line, fav.headsign));

/**
 * The departures a line group shows. Collapsed groups show the first few, except that a single hidden
 * departure is shown rather than hidden behind an expand button; a filtered board shows all.
 */
export const visibleInGroup = (departures: Departure[], isExpanded: boolean, isFiltered: boolean) => {
    const perGroup = DEPARTURES_CONFIG.VISIBLE_PER_GROUP;
    const showAllByDefault = departures.length - perGroup === 1;
    const visible = isExpanded || isFiltered || showAllByDefault ? departures : departures.slice(0, perGroup);
    return {
        visible,
        hiddenCount: departures.length - visible.length,
        hasMore: !showAllByDefault && departures.length > perGroup && !isFiltered,
    };
};

/** Line groups that hide one of `tripIds` beyond their collapsed rows, so the board can open them. */
export const groupsHidingTrips = (groups: DepartureLineGroup[], tripIds: ReadonlySet<string>): string[] => {
    const result: string[] = [];
    for (const lineGroup of groups) {
        for (const subGroup of lineGroup.subGroups) {
            const hidden = subGroup.departures.slice(DEPARTURES_CONFIG.VISIBLE_PER_GROUP);
            if (hidden.some(dep => holdsTrip(dep, tripIds))) result.push(subGroup.groupId);
        }
    }
    return result;
};

/** The names of the lines pinned in `city`, each once, in pinned order; directions and stops don't matter. */
export const pinnedLineNames = (lines: readonly FavoriteLine[], city: string): string[] =>
    [...new Set(lines.filter(fav => fav.city === city).map(fav => fav.line))];

/** Every line a rider follows: the pinned lines and all lines serving the pinned stops. */
export const favoriteLineNames = (lines: readonly FavoriteLine[], stops: readonly { lines: readonly StopLine[] }[]): Set<string> => {
    const names = new Set<string>();
    for (const fav of lines) names.add(fav.line);
    for (const stop of stops) for (const line of stop.lines) names.add(line.name);
    return names;
};

/** A stop the home sheet's favourites list: pinned itself (`lines` null), or only for its pinned lines. */
export interface HomeFavoriteStop<S> {
    /** Undefined for lines pinned at a stop that no longer resolves; they still show, under an unknown stop. */
    stop: S | undefined;
    lines: FavoriteLine[] | null;
    /** The id its departures were requested under: the pin's own, which may be an alias of `stop.id`. */
    requestId: string;
}

/**
 * The home sheet's favourites as one row per stop: stops with pinned lines first, in pin order, then pinned
 * stops not already listed; a stop that is both pinned and has pinned lines shows all its departures. Lines
 * pinned under different ids of one stop share its row.
 */
export const homeFavoriteStops = <S extends { id: string }>(
    lineGroups: readonly { stopId: string; lines: FavoriteLine[] }[],
    lineStops: ReadonlyMap<string, S>,
    pinned: readonly S[],
    limit: number,
): HomeFavoriteStop<S>[] => {
    const pinnedIds = new Set(pinned.map(stop => stop.id));
    const rows: HomeFavoriteStop<S>[] = [];
    const byStop = new Map<string, HomeFavoriteStop<S>>();
    for (const group of lineGroups) {
        const stop = lineStops.get(group.stopId);
        const key = stop?.id ?? group.stopId;
        const row = byStop.get(key);
        if (row) {
            if (row.lines) row.lines = [...row.lines, ...group.lines];
            continue;
        }
        const added = { stop, lines: stop && pinnedIds.has(stop.id) ? null : group.lines, requestId: group.stopId };
        byStop.set(key, added);
        rows.push(added);
    }
    for (const stop of pinned) if (!byStop.has(stop.id)) rows.push({ stop, lines: null, requestId: stop.id });
    return rows.slice(0, limit);
};
