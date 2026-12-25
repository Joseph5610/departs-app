import { normalizeRouteType } from '../../../_core/utils/routeTypes';
import { DUK_CONFIG } from '../../../_feeds/duk/config';
import type { DukBoardDeparture } from '../../../_feeds/duk/dukStationBoard';
import type { GtfsRoute } from '../../../_feeds/gtfs/gtfsData';
import type { GtfsDepartureTuple } from '../../../_feeds/gtfs/types';
import type { DepartureSource } from '../../gtfs/departures/departuresMapper';
import { nameKey } from '../../../../shared/text';

const minuteOf = (epochMs: number) => Math.round(epochMs / 60_000);
const linkKey = (node: string, line: string, epochMs: number) => `${node}|${line.toUpperCase()}|${minuteOf(epochMs)}`;
const trainKey = (node: string, epochMs: number) => `${node}|${minuteOf(epochMs)}`;
const lineKey = (node: string, line: string) => `${node}|${line.toUpperCase()}`;

/** The timetable trip a board departure is. */
export interface TimetableLink {
    tripId: string;
    routeId: string;
    line: string;
    headsign: string;
    routeType: string | number;
    isWheelchairAccessible: boolean | null;
    isRequestStop: boolean;
}

/** The timetable departures of the requested nodes, as board departures are looked up in them. */
export interface TimetableIndex {
    byLine: Map<string, TimetableLink[]>;
    trains: Map<string, TimetableLink[]>;
    /** The mode of each line the timetable has at a node, for board entries that link to no trip and carry no traction. */
    lineTypes: Map<string, string | number>;
}

const push = (index: Map<string, TimetableLink[]>, key: string, link: TimetableLink) => {
    const bucket = index.get(key);
    if (bucket) bucket.push(link);
    else index.set(key, [link]);
};

/** `sources` are filed under the bare node. */
export function indexTimetable(sources: readonly DepartureSource[], routes: Record<string, GtfsRoute>): TimetableIndex {
    const index: TimetableIndex = { byLine: new Map(), trains: new Map(), lineTypes: new Map() };
    for (const { stopId: node, tuple } of sources) {
        const route = routes[tuple[1]];
        if (!route) continue;
        const link = toLink(tuple, route);
        const ofLine = lineKey(node, link.line);
        if (!index.lineTypes.has(ofLine)) index.lineTypes.set(ofLine, route.type);
        push(index.byLine, linkKey(node, link.line, tuple[3]), link);
        if (normalizeRouteType(route.type) === 'train') push(index.trains, trainKey(node, tuple[3]), link);
    }
    return index;
}

export const lineTypeAt = (index: TimetableIndex, node: string, line: string): string | number | undefined =>
    index.lineTypes.get(lineKey(node, line));

/** A board without repeats: Portabo lists a trip it knows from two sources twice, not always with the platform; the live copy comes first. */
export function distinctEntries(board: readonly DukBoardDeparture[]): DukBoardDeparture[] {
    const seen = new Set<string>();
    return board.filter(entry => {
        const identity = `${entry.line}|${directionKey(entry.direction)}|${entry.scheduledMs}`;
        if (seen.has(identity)) return false;
        seen.add(identity);
        return true;
    });
}

/**
 * The timetable trip of each board departure of `node`, each trip taken once: by line and minute, then, for trains
 * left over, by minute alone, as the board and the timetable may name a train's line differently (`U57`, `S57`).
 */
export function linkBoard(entries: readonly DukBoardDeparture[], node: string, index: TimetableIndex): Map<DukBoardDeparture, TimetableLink> {
    const directionsAt = new Map<string, Set<string>>();
    for (const entry of entries) {
        const key = linkKey(node, entry.line, entry.scheduledMs);
        const directions = directionsAt.get(key) ?? new Set<string>();
        directions.add(directionKey(entry.direction));
        directionsAt.set(key, directions);
    }

    const linked = new Map<DukBoardDeparture, TimetableLink>();
    const used = new Set<TimetableLink>();
    for (const entry of entries) {
        const key = linkKey(node, entry.line, entry.scheduledMs);
        const isOneWay = (directionsAt.get(key)?.size ?? 0) <= 1;
        const link = pickLink(index.byLine.get(key), entry, used, isOneWay) ?? nearbyLink(index.byLine, entry, node, used);
        if (!link) continue;
        used.add(link);
        linked.set(entry, link);
    }

    const unlinkedTrains = new Map<string, DukBoardDeparture[]>();
    for (const entry of entries) {
        // An arriving train must not take the trip of one that departs at that minute.
        if (linked.has(entry) || !isTrain(entry) || entry.direction === DUK_CONFIG.TERMINATING_DIRECTION) continue;
        const key = trainKey(node, entry.scheduledMs);
        const waiting = unlinkedTrains.get(key);
        if (waiting) waiting.push(entry);
        else unlinkedTrains.set(key, [entry]);
    }
    for (const [key, waiting] of unlinkedTrains) {
        const free = (index.trains.get(key) ?? []).filter(link => !used.has(link));
        const isOnlyOne = waiting.length === 1 && free.length === 1;
        for (const entry of waiting) {
            const link = isOnlyOne ? free[0] : onlyOneHeading(free, entry, used);
            if (!link) continue;
            used.add(link);
            linked.set(entry, link);
        }
    }
    return linked;
}

const isTrain = (entry: DukBoardDeparture) => entry.traction !== null && DUK_CONFIG.TRACTION_ROUTE_TYPES.get(entry.traction) === 'train';

/** The one unused trip heading where the board says; undefined when none or several do. */
function onlyOneHeading(candidates: readonly TimetableLink[], entry: DukBoardDeparture, used: ReadonlySet<TimetableLink>): TimetableLink | undefined {
    const heading = candidates.filter(link => !used.has(link) && headsTo(link, entry));
    return heading.length === 1 ? heading[0] : undefined;
}

/**
 * The timetable departure a board entry is: the same line and minute can leave in both directions,
 * so the one heading where the board says wins. A trip heading elsewhere is still the entry's when
 * the board shows that minute going one way only (through-running beyond the timetable's end).
 */
function pickLink(
    candidates: TimetableLink[] | undefined,
    entry: DukBoardDeparture,
    used: ReadonlySet<TimetableLink>,
    isOneWay: boolean
): TimetableLink | undefined {
    let fallback: TimetableLink | undefined;
    for (const link of candidates ?? []) {
        if (used.has(link)) continue;
        if (headsTo(link, entry)) return link;
        if (isOneWay) fallback ??= link;
    }
    return fallback;
}

/** A timetable departure heading the same way within a couple of minutes, where JDF and Portabo times differ. */
function nearbyLink(
    byLine: Map<string, TimetableLink[]>,
    entry: DukBoardDeparture,
    node: string,
    used: ReadonlySet<TimetableLink>
): TimetableLink | undefined {
    for (let offset = 1; offset <= DUK_CONFIG.LINK_TOLERANCE_MINS; offset++) {
        for (const sign of [-1, 1]) {
            const candidates = byLine.get(linkKey(node, entry.line, entry.scheduledMs + sign * offset * 60_000));
            const link = pickLink(candidates, entry, used, false);
            if (link) return link;
        }
    }
    return undefined;
}

function headsTo(link: TimetableLink, entry: DukBoardDeparture): boolean {
    const direction = directionKey(entry.direction);
    const headsign = directionKey(link.headsign);
    return !!direction && !!headsign && (direction.includes(headsign) || headsign.includes(direction));
}

/** A stop name reduced to its last part for comparison: "Ústí n.L.,Dobětice točna" -> "dobeticetocna". */
function directionKey(name: string): string {
    const last = name.split(',').pop() ?? name;
    return nameKey(last);
}

function toLink(tuple: GtfsDepartureTuple, route: GtfsRoute): TimetableLink {
    const wheelchair = tuple[4];
    return {
        tripId: tuple[0],
        routeId: tuple[1],
        line: String(route.name),
        headsign: tuple[2],
        routeType: route.type,
        isWheelchairAccessible: wheelchair === 1 ? true : wheelchair === 2 ? false : null,
        isRequestStop: tuple[5] === 1,
    };
}
