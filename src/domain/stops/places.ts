import type { BoardStop, Entrance, PlacesFile, Platform, Station, Stop, StopModel } from '@/types';
import { routeJoinKey } from '@/domain/routes';
import { getOrCreate } from '@/lib/memoize';
import { departuresRequestId, resolveStop } from './model';

/** A stop of one network. */
interface StopRef { city: string; id: string }

/** Each shared station and platform with the other networks' ones standing at its place (`places.json`), best match first. */
export interface Places {
    stations: ReadonlyMap<string, readonly StopRef[]>;
    platforms: ReadonlyMap<string, readonly StopRef[]>;
    /** By `<network>|<other network>`, the first one's lines (`routeJoinKey`) with the other's names for them. */
    lines: ReadonlyMap<string, LineNames>;
    /** By `<network>|<other network>`, the cells of the first one's coverage where it has only what the other has too. */
    covered: ReadonlyMap<string, CoveredArea>;
}

type StopKind = 'stations' | 'platforms';

/** Coverage cells with only shared stations, and those with only shared platforms, by their count when that was told. */
interface CoveredArea {
    cells: Readonly<Record<StopKind, ReadonlyMap<string, number>>>;
    /** The other network's stops standing in for them. */
    sharedIds: Readonly<Record<StopKind, readonly string[]>>;
}

/** Lines of one network (`routeJoinKey`) by the name another gives them. */
export type LineNames = ReadonlyMap<string, string>;

const NO_LINES: LineNames = new Map();
export const NO_PLACES: Places = { stations: new Map(), platforms: new Map(), lines: new Map(), covered: new Map() };

const keyOf = (city: string, id: string): string => `${city}|${id}`;

export function buildPlaces(file: PlacesFile): Places {
    const stations = new Map<string, StopRef[]>();
    const platforms = new Map<string, StopRef[]>();
    const lines = new Map<string, Map<string, string>>();
    const covered = new Map<string, CoveredArea>();
    for (const { networks: [a, b], ...pairs } of file.links) {
        for (const [index, list] of [[stations, pairs.stations], [platforms, pairs.platforms]] as const) {
            for (const [idA, idB] of list) {
                getOrCreate(index, keyOf(a, idA), (): StopRef[] => []).push({ city: b, id: idB });
                getOrCreate(index, keyOf(b, idB), (): StopRef[] => []).push({ city: a, id: idA });
            }
        }
        pairs.covered?.forEach((cells, i) => {
            covered.set(i === 0 ? keyOf(a, b) : keyOf(b, a), {
                cells: { stations: new Map(Object.entries(cells.stations)), platforms: new Map(Object.entries(cells.platforms)) },
                sharedIds: { stations: pairs.stations.map(pair => pair[1 - i]), platforms: pairs.platforms.map(pair => pair[1 - i]) },
            });
        });
        for (const [type, nameA, nameB] of pairs.lines ?? []) {
            for (const [from, to, name, theirs] of [[a, b, nameA, nameB], [b, a, nameB, nameA]] as const) {
                const names = getOrCreate(lines, keyOf(from, to), () => new Map<string, string>());
                // A line with several names there goes by its own where that is one of them.
                if (!names.has(routeJoinKey(type, name)) || name === theirs) names.set(routeJoinKey(type, name), theirs);
            }
        }
    }
    return { stations, platforms, lines, covered };
}

/** One network's stops, as many of them as the map or the search takes. */
export interface NetworkStops {
    city: string;
    stations: readonly Station[];
    platforms: ReadonlyArray<Platform | Entrance>;
}

/**
 * Several networks' stops as one list each, the first network's whole and every further one's without the
 * stations and platforms standing at the place of one already listed.
 */
export function mergeNetworkStops(networks: readonly NetworkStops[], places: Places): { stations: Station[]; platforms: Array<Platform | Entrance> } {
    const stations: Station[] = [];
    const platforms: Array<Platform | Entrance> = [];
    const listed = { stations: new Set<string>(), platforms: new Set<string>() };
    for (const { city, ...stops } of networks) {
        const isShared = (kind: 'stations' | 'platforms', id: string) =>
            places[kind].get(keyOf(city, id))?.some(ref => listed[kind].has(keyOf(ref.city, ref.id))) ?? false;
        const newStations = stops.stations.filter(s => !isShared('stations', s.id));
        const newPlatforms = stops.platforms.filter(p => p.kind === 'entrance' || !isShared('platforms', p.id));
        for (const s of newStations) { stations.push(s); listed.stations.add(keyOf(city, s.id)); }
        for (const p of newPlatforms) { platforms.push(p); if (p.kind === 'platform') listed.platforms.add(keyOf(city, p.id)); }
    }
    return { stations, platforms };
}

/** The id `wanted`'s network gives the place of `city`'s `stop`: its platform there, else its whole station; null where it has neither. */
export function stopSharedWith(wanted: string, city: string, stop: Stop | undefined, places: Places): string | null {
    if (!stop) return null;
    const idIn = (refs: readonly StopRef[] | undefined) => refs?.find(ref => ref.city === wanted)?.id;
    const platform = stop.kind === 'platform' ? idIn(places.platforms.get(keyOf(city, stop.id))) : undefined;
    return platform ?? idIn(places.stations.get(keyOf(city, stop.kind === 'platform' ? stop.station : stop.id))) ?? null;
}

/** A board's place in another network. */
export interface StopTwin {
    city: string;
    /** The ids its network's departures API is asked for (`departuresRequestId`), one per station. */
    departuresIds: string[];
    /** Its network's stops, which name its departures' platforms. */
    model: StopModel;
    /** Each platform of the board with that network's platform on the same spot, best match first. */
    platforms: ReadonlyArray<readonly [Platform, Platform]>;
    /** Its network's lines the board's network runs too, by the board's names for them. */
    lines: LineNames;
    /** The board's own lines its network runs too. */
    ownLines: LineNames;
}

/** The other networks' stations at a station's place; for a platform's or a section's board, the platforms on its own spots. */
const sharedStops = (board: BoardStop, ownCity: string, places: Places): readonly StopRef[] => board.kind === 'station'
    ? places.stations.get(keyOf(ownCity, board.id)) ?? []
    : board.platforms.flatMap(p => places.platforms.get(keyOf(ownCity, p.id)) ?? []);

/**
 * The cells of `city`'s coverage where `other` has every `kind` of stop it has, with their counts; none known before the
 * places are, nor once `other`'s stops (`model`, null while they load) lack one the places name: they are of another build.
 */
export function coveredBy(other: string, city: string, kind: StopKind, places: Places, model: StopModel | null): ReadonlyMap<string, number> | undefined {
    const area = places.covered.get(keyOf(city, other));
    if (!area) return undefined;
    const isDrawn = (id: string) => {
        const stop = kind === 'stations' ? model?.stationsById.get(id) : model?.byId.get(id);
        return !!stop && !('alightOnly' in stop && stop.alightOnly);
    };
    return !model || area.sharedIds[kind].every(isDrawn) ? area.cells[kind] : undefined;
}

/** The first of `cities` whose network stops at `board`'s place too. */
export function sharingCity(board: BoardStop, ownCity: string, cities: readonly string[], places: Places): string | null {
    const sharing = new Set(sharedStops(board, ownCity, places).map(ref => ref.city));
    return cities.find(city => sharing.has(city)) ?? null;
}

/**
 * `board`'s place in `city`'s network: a station's board takes the stations there whole, a platform's or a
 * section's only the platforms on its own. Null when `model` has none of them.
 */
export function stopTwin(board: BoardStop, ownCity: string, city: string, model: StopModel, places: Places): StopTwin | null {
    const platformIn = (ref: StopRef): Platform | undefined => {
        const stop = ref.city === city ? model.byId.get(ref.id) : undefined;
        return stop?.kind === 'platform' ? stop : undefined;
    };
    const idsByStation = new Map<string, Set<string>>();
    for (const ref of sharedStops(board, ownCity, places)) {
        if (ref.city !== city) continue;
        const station = board.kind === 'station' ? model.stationsById.get(ref.id)?.id : platformIn(ref)?.station;
        if (station) getOrCreate(idsByStation, station, () => new Set<string>()).add(ref.id);
    }
    if (idsByStation.size === 0) return null;
    const departuresIds = [...idsByStation].flatMap(([station, ids]) => {
        const twin = board.kind === 'station' ? model.stationsById.get(station) : resolveStop(model, [...ids].join(','));
        return twin ? [departuresRequestId(twin)] : [];
    });
    const platforms = board.platforms.flatMap(own => (places.platforms.get(keyOf(ownCity, own.id)) ?? []).flatMap((ref) => {
        const other = platformIn(ref);
        // `byId` holds the network's platforms as its own app would see them, without their city.
        return other ? [[own, { ...other, city }] as const] : [];
    }));
    return { city, departuresIds, model, platforms, lines: places.lines.get(keyOf(city, ownCity)) ?? NO_LINES, ownLines: places.lines.get(keyOf(ownCity, city)) ?? NO_LINES };
}
