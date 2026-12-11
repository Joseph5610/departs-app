import type { Departure } from '@/types';
import { DEPARTURES_CONFIG } from '@/config/transit';
import { foldDiacritics } from '@shared/text';
import { sortByExpectedTime } from './board';

const NO_DEPARTURES: Departure[] = [];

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
 * on both, as two towns' buses of one number leave a stop at once to different places.
 */
const sameTripRank = (own: Departure, other: Departure, ownWords: Set<string>, otherWords: Set<string>): number | null => {
    const sameLine = String(own.line).toUpperCase() === String(other.line).toUpperCase();
    const sameWord = sharesWord(ownWords, otherWords);
    if (sameLine && sameWord) return 0;
    if (own.type !== 'train') return null;
    if (sameWord) return 1;
    return sameLine ? 2 : null;
};

/**
 * The board's departures with those of a neighbouring network at the same place (`city`), in expected-time
 * order, each of the neighbour's tagged with its network. A trip both networks list (a train across the
 * border) shows once: the board's own, with the neighbour's live delay where only that carries one, and the
 * neighbour's trip as its `twin`. Each departure
 * pairs with at most one of the other network's, surest pairs first.
 */
export const withNetworkDepartures = (own: Departure[], other: Departure[], city: string | null): Departure[] => {
    if (!city || other.length === 0) return own;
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
                const rank = sameTripRank(candidate.dep, dep, candidate.words, words);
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

    const tag = (dep: Departure): Departure => (dep.city === city ? dep : { ...dep, city });
    const added = other.filter(dep => !pairedOther.has(dep)).map(tag);
    let replacedAny = false;
    const merged = own.map(dep => {
        const twin = pairedOwn.get(dep);
        if (!twin) return dep;
        replacedAny = true;
        const link = twin.tripId ? { twin: { city, tripId: twin.tripId, vehicleId: twin.vehicleId ?? null } } : {};
        // The board's own row stays, in its own line and spelling, with the neighbour's live delay.
        return dep.delay !== null || twin.delay === null
            ? { ...dep, ...link }
            : { ...dep, ...link, delay: twin.delay, timestamp: twin.timestamp };
    });
    if (added.length === 0 && !replacedAny) return own;
    return sortByExpectedTime([...merged, ...added]);
};

/** Only the departures of `network`: a neighbour's slug, or `ownCity` for the board's own; all of them when null. */
export const departuresOfNetwork = (departures: Departure[], network: string | null, ownCity: string): Departure[] => {
    if (!network) return departures;
    const kept = departures.filter(dep => (dep.city ?? ownCity) === network);
    return kept.length === departures.length ? departures : kept.length === 0 ? NO_DEPARTURES : kept;
};

/** The networks whose departures the board shows, its own first; one network means nothing to filter. */
export const boardNetworks = (departures: Departure[], ownCity: string): string[] => {
    const networks = new Set([ownCity]);
    for (const dep of departures) if (dep.city) networks.add(dep.city);
    return [...networks];
};
