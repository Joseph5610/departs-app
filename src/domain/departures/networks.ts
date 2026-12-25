import type { Departure, Platform, StopLine } from '@/types';
import { DEPARTURES_CONFIG } from '@/config/transit';
import { foldDiacritics } from '@shared/text';
import { routeJoinKey } from '@/domain/routes';
import { sortByExpectedTime } from './board';
import { sharedPlatformTest, withSharedPlatforms } from './platforms';

const NO_DEPARTURES: Departure[] = [];
const NO_LINES: readonly StopLine[] = [];

const minuteOf = (dep: Departure): number => Math.floor(Date.parse(dep.scheduled) / 60_000);

/** The names a departure's line goes by: the board's, then the timetable's where that differs. */
const lineNames = (dep: Departure): string[] => (dep.timetableLine ? [String(dep.line), dep.timetableLine] : [String(dep.line)]);

const runsOneLine = (a: Departure, b: Departure): boolean =>
    lineNames(a).some(name => lineNames(b).some(other => name.toUpperCase() === other.toUpperCase()));

const headsignWords = (headsign: string): Set<string> =>
    new Set(foldDiacritics(headsign).split(/[^a-z0-9]+/).filter(word => word.length >= DEPARTURES_CONFIG.SAME_TRIP_WORD_CHARS));

const sharesWord = (a: Set<string>, b: Set<string>): boolean => {
    for (const word of a) if (b.has(word)) return true;
    return false;
};

/**
 * How sure it is that two networks' departures of one mode, at about one time, are one trip; lower is surer,
 * null when they are not. The networks spell headsigns their own way (`Hlavní nádraží`, `Brno hl. n.`) and a
 * train's line too (`Sp5`, `S5`), so a train matches on either; a bus, whose line both networks number alike,
 * on both, as two towns' buses of one number leave a stop at once to different places. From one platform the
 * line is enough: a network may end the trip at its border (`Štětí,záv.`, `Mělník,Mlazice`).
 */
const sameTripRank = (own: Departure, other: Departure, ownWords: Set<string>, otherWords: Set<string>, sharesPlatform: (own: Departure, other: Departure) => boolean): number | null => {
    const sameLine = runsOneLine(own, other);
    const sameWord = sharesWord(ownWords, otherWords);
    if (sameLine && sameWord) return 0;
    if (own.type !== 'train') return sameLine && sharesPlatform(own, other) ? 1 : null;
    if (sameWord) return 1;
    return sameLine ? 2 : null;
};

/** The neighbour's place at the board's (`StopTwin`): its network, the platforms the two share and the lines both run. */
export interface NeighbourPlace {
    city: string;
    platforms: ReadonlyArray<readonly [Platform, Platform]>;
    /** The neighbour's lines both run, by the board's names for them. */
    lines: ReadonlyMap<string, string>;
    /** The board's own lines both run. */
    ownLines: ReadonlyMap<string, string>;
}

/** What the board calls a neighbour's direction and platform. */
type Way = Pick<Departure, 'directionId' | 'platformDirection'>;

const lineKey = (dep: Pick<Departure, 'type' | 'line'>): string => routeJoinKey(dep.type, String(dep.line));
const wayKey = (dep: Departure): string => `${lineKey(dep)}|${dep.directionId}|${dep.platformStopId ?? dep.stopId ?? ''}`;

const sharedName = (dep: Departure, names: ReadonlyMap<string, string>): string | undefined => {
    for (const line of lineNames(dep)) {
        const name = names.get(lineKey({ type: dep.type, line }));
        if (name) return name;
    }
    return undefined;
};

/** The names the board shows its lines under (`U57`) by the timetable's (`S57`), where it shows none under that. */
const shownNames = (own: readonly Departure[]): Map<string, string> => {
    const names = new Map<string, string>();
    for (const dep of own) if (dep.timetableLine) names.set(lineKey({ type: dep.type, line: dep.timetableLine }), String(dep.line));
    for (const dep of own) names.delete(lineKey(dep));
    return names;
};

/** The board's ways by the neighbour's (`wayKey`), told by the trips both list; null where those disagree. */
const sharedWays = (pairs: ReadonlyMap<Departure, Departure>): Map<string, Way | null> => {
    const ways = new Map<string, Way | null>();
    for (const [own, other] of pairs) {
        const way: Way = { directionId: own.directionId, platformDirection: own.platform ? undefined : own.platformDirection };
        const known = ways.get(wayKey(other));
        const agrees = !known || (known.directionId === way.directionId && known.platformDirection === way.platformDirection);
        ways.set(wayKey(other), known === null || !agrees ? null : way);
    }
    return ways;
};

/**
 * The board's departures with those of a neighbouring network at the same place, in expected-time order, each
 * tagged with the networks running its line. A trip both list (a train across the border) shows once: the board's
 * own, with the neighbour's live delay where only that carries one, and the neighbour's trip as its `twin`. Each
 * departure pairs with at most one of the other network's, surest pairs first. The neighbour's other departures of
 * a line both run join the board's own line: a busy station's list ends hours before a quieter network's, so its
 * later trips have nothing to pair with. `stopLines` are the lines of the board's stop, for their colours.
 */
export const withNetworkDepartures = (ownDepartures: Departure[], neighbours: Departure[], ownCity: string, neighbour: NeighbourPlace | null, stopLines: readonly StopLine[] = NO_LINES): Departure[] => {
    if (!neighbour) return ownDepartures;
    const { city, platforms: platformPairs, lines, ownLines } = neighbour;
    const own = withSharedPlatforms(ownDepartures, platformPairs);
    if (neighbours.length === 0 && !own.some(dep => sharedName(dep, ownLines))) return own;
    const other = withSharedPlatforms(neighbours.map((dep): Departure => (dep.city === city ? dep : { ...dep, city })), platformPairs);
    const sharesPlatform = sharedPlatformTest(platformPairs);
    const ownByMinute = new Map<string, Array<{ dep: Departure; words: Set<string> }>>();
    for (const dep of own) {
        const key = `${dep.type}|${minuteOf(dep)}`;
        const entry = { dep, words: headsignWords(dep.headsign) };
        const list = ownByMinute.get(key);
        if (list) list.push(entry);
        else ownByMinute.set(key, [entry]);
    }

    const pairs: Array<{ own: Departure; other: Departure; rank: number }> = [];
    for (const dep of other) {
        const minute = minuteOf(dep);
        const scheduled = Date.parse(dep.scheduled);
        const words = headsignWords(dep.headsign);
        for (let m = minute - 1; m <= minute + 1; m++) {
            for (const candidate of ownByMinute.get(`${dep.type}|${m}`) ?? []) {
                if (Math.abs(Date.parse(candidate.dep.scheduled) - scheduled) > DEPARTURES_CONFIG.SAME_TRIP_WINDOW_MS) continue;
                const rank = sameTripRank(candidate.dep, dep, candidate.words, words, sharesPlatform);
                if (rank !== null) pairs.push({ own: candidate.dep, other: dep, rank });
            }
        }
    }
    pairs.sort((a, b) => a.rank - b.rank);

    const pairedOwn = new Map<Departure, Departure>();
    const pairedOther = new Set<Departure>();
    for (const pair of pairs) {
        if (pairedOwn.has(pair.own) || pairedOther.has(pair.other)) continue;
        pairedOwn.set(pair.own, pair.other);
        pairedOther.add(pair.other);
    }

    const both = [ownCity, city];
    const ways = sharedWays(pairedOwn);
    const shown = shownNames(own);
    const colors = new Map([...own.map(dep => [lineKey(dep), dep.route_color] as const), ...stopLines.map(({ name, type, route_color }) => [lineKey({ type, line: name }), route_color] as const)]);
    const merged = own.map((dep): Departure => {
        const twin = pairedOwn.get(dep);
        if (!twin) return { ...dep, networks: sharedName(dep, ownLines) ? both : [ownCity] };
        // The board's own row stays, in its own line and spelling, with the neighbour's live delay.
        return {
            ...dep,
            networks: both,
            ...(twin.tripId ? { twin: { city, tripId: twin.tripId, vehicleId: twin.vehicleId ?? null } } : {}),
            ...(dep.delay === null && twin.delay !== null ? { delay: twin.delay, timestamp: twin.timestamp } : {}),
        };
    });
    const added = other.filter(dep => !pairedOther.has(dep)).map((dep): Departure => {
        const name = sharedName(dep, lines);
        if (!name) return { ...dep, networks: [city] };
        const line = shown.get(lineKey({ type: dep.type, line: name })) ?? name;
        const way = ways.get(wayKey(dep));
        return {
            ...dep,
            networks: both,
            line,
            route_color: colors.get(lineKey({ type: dep.type, line })) ?? dep.route_color,
            ...(way ? { directionId: way.directionId } : {}),
            ...(way?.platformDirection && !dep.platform ? { platformDirection: way.platformDirection } : {}),
        };
    });
    return sortByExpectedTime([...merged, ...added]);
};

/** The departure whose trip a tap opens: the row's own, or its twin's where only the neighbour names the trip; null when neither does. */
export const departureToOpen = (dep: Departure): (Departure & { tripId: string }) | null => {
    const { tripId, twin, ...row } = dep;
    if (tripId) return { ...dep, tripId };
    return twin ? { ...row, tripId: twin.tripId, vehicleId: twin.vehicleId ?? undefined, city: twin.city } : null;
};

/** Only the departures of lines `network` runs; all of them when null. One without `networks` is the board's own, on a board its neighbour has nothing for. */
export const departuresOfNetwork = (departures: Departure[], network: string | null): Departure[] => {
    if (!network) return departures;
    const kept = departures.filter(dep => !dep.networks || dep.networks.includes(network));
    return kept.length === departures.length ? departures : kept.length === 0 ? NO_DEPARTURES : kept;
};

/** The networks whose lines the board shows, its own first; one network means nothing to filter. */
export const boardNetworks = (departures: Departure[], ownCity: string): string[] =>
    [...new Set([ownCity, ...departures.flatMap(dep => dep.networks ?? [])])];
