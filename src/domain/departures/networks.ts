import type { Departure, Platform } from '@/types';
import { DEPARTURES_CONFIG } from '@/config/transit';
import { foldDiacritics } from '@shared/text';
import { getOrCreate } from '@/lib/memoize';
import { sortByExpectedTime } from './board';
import type { DepartureLineGroup } from './grouping';
import { sharedPlatformTest, withSharedPlatforms } from './platforms';

const NO_DEPARTURES: Departure[] = [];
const NO_PAIRS: ReadonlyArray<readonly [Platform, Platform]> = [];

const minuteOf = (dep: Departure): number => Math.floor(Date.parse(dep.scheduled) / 60_000);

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
    const sameLine = String(own.line).toUpperCase() === String(other.line).toUpperCase();
    const sameWord = sharesWord(ownWords, otherWords);
    if (sameLine && sameWord) return 0;
    if (own.type !== 'train') return sameLine && sharesPlatform(own, other) ? 1 : null;
    if (sameWord) return 1;
    return sameLine ? 2 : null;
};

/** A line both networks run, known by a trip they share. */
interface SharedLine {
    own: Departure;
    /** By the neighbour's direction and platform (`wayKey`), what the board calls them; null where its trips disagree. */
    ways: Map<string, Pick<Departure, 'directionId' | 'platformDirection'> | null>;
}

const lineKey = (dep: Departure): string => `${dep.type}|${String(dep.line).toUpperCase()}`;
const wayKey = (dep: Departure): string => `${dep.directionId}|${dep.platformStopId ?? dep.stopId ?? ''}`;

const sharedLines = (pairs: ReadonlyMap<Departure, Departure>): Map<string, SharedLine> => {
    const lines = new Map<string, SharedLine>();
    for (const [own, other] of pairs) {
        if (lineKey(own) !== lineKey(other)) continue;
        const { ways } = getOrCreate(lines, lineKey(own), (): SharedLine => ({ own, ways: new Map() }));
        const way = { directionId: own.directionId, platformDirection: own.platform ? undefined : own.platformDirection };
        const known = ways.get(wayKey(other));
        const agrees = !known || (known.directionId === way.directionId && known.platformDirection === way.platformDirection);
        ways.set(wayKey(other), known === null || !agrees ? null : way);
    }
    return lines;
};

/** A neighbour's departure the board's own network does not list, under the board's own line where both run it. */
const underSharedLine = (dep: Departure, lines: ReadonlyMap<string, SharedLine>): Departure => {
    const line = lines.get(lineKey(dep));
    if (!line) return dep;
    const way = line.ways.get(wayKey(dep));
    return {
        ...dep,
        sharedLine: true,
        line: line.own.line,
        route_color: line.own.route_color ?? dep.route_color,
        ...(way ? { directionId: way.directionId } : {}),
        ...(way?.platformDirection && !dep.platform ? { platformDirection: way.platformDirection } : {}),
    };
};

/**
 * The board's departures with those of a neighbouring network at the same place (`city`), in expected-time
 * order, each of the neighbour's tagged with its network. A trip both networks list (a train across the
 * border) shows once: the board's own, with the neighbour's live delay where only that carries one, and the
 * neighbour's trip as its `twin`. Each departure pairs with at most one of the other network's, surest pairs
 * first. The neighbour's other departures of a line shared that way join the board's own line: a busy station's
 * list ends hours before a quieter network's, so its later trips have nothing to pair with. `platformPairs` are
 * the platforms the two share, which both networks' departures are named by (`withSharedPlatforms`).
 */
export const withNetworkDepartures = (ownDepartures: Departure[], neighbours: Departure[], city: string | null, platformPairs = NO_PAIRS): Departure[] => {
    if (!city) return ownDepartures;
    const own = withSharedPlatforms(ownDepartures, platformPairs);
    if (neighbours.length === 0) return own;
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

    const lines = sharedLines(pairedOwn);
    const added = other.filter(dep => !pairedOther.has(dep)).map(dep => underSharedLine(dep, lines));
    let replacedAny = false;
    const merged = own.map(dep => {
        const twin = pairedOwn.get(dep);
        if (!twin) return dep;
        replacedAny = true;
        const link = { sharedWith: city, ...(twin.tripId ? { twin: { city, tripId: twin.tripId, vehicleId: twin.vehicleId ?? null } } : {}) };
        // The board's own row stays, in its own line and spelling, with the neighbour's live delay.
        return dep.delay !== null || twin.delay === null
            ? { ...dep, ...link }
            : { ...dep, ...link, delay: twin.delay, timestamp: twin.timestamp };
    });
    if (added.length === 0 && !replacedAny) return own;
    return sortByExpectedTime([...merged, ...added]);
};

/** The departure whose trip a tap opens: the row's own, or its twin's where only the neighbour names the trip; null when neither does. */
export const departureToOpen = (dep: Departure): (Departure & { tripId: string }) | null => {
    const { tripId, twin, sharedWith: _sharedWith, ...row } = dep;
    if (tripId) return { ...dep, tripId };
    return twin ? { ...row, tripId: twin.tripId, vehicleId: twin.vehicleId ?? undefined, city: twin.city } : null;
};

/** Only the departures `network` lists, shared ones too: a neighbour's slug, or `ownCity` for the board's own; all of them when null. */
export const departuresOfNetwork = (departures: Departure[], network: string | null, ownCity: string): Departure[] => {
    if (!network) return departures;
    const kept = departures.filter(dep => (dep.city ?? ownCity) === network || dep.sharedWith === network);
    return kept.length === departures.length ? departures : kept.length === 0 ? NO_DEPARTURES : kept;
};

/** The networks whose departures the board shows, its own first; one network means nothing to filter. */
export const boardNetworks = (departures: Departure[], ownCity: string): string[] => {
    const networks = new Set([ownCity]);
    for (const dep of departures) {
        const other = dep.city ?? dep.sharedWith;
        if (other) networks.add(other);
    }
    return [...networks];
};

/** The other network running a line of the board too, by any of its departures; undefined for a line of one network. */
export const lineSharedWith = (group: DepartureLineGroup): string | undefined => {
    for (const { departures } of group.subGroups) for (const dep of departures) {
        const other = dep.sharedWith ?? (dep.sharedLine ? dep.city : undefined);
        if (other) return other;
    }
    return undefined;
};
