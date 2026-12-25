import type { Departure, Platform, StopModel } from '@/types';
import { getOrCreate, mapStable } from '@/lib/memoize';
import { parseStopRequest } from '@shared/stopIds';

/** Marks a boarding key that names a platform by its direction, so it never equals a platform code. */
const DIRECTION_KEY_PREFIX = '→';

/** Where a departure boards on a station board: its platform code, else the direction its platform serves, else ''. */
export const boardingKey = (dep: Pick<Departure, 'platform' | 'platformDirection'>): string =>
    dep.platform ?? (dep.platformDirection ? `${DIRECTION_KEY_PREFIX}${dep.platformDirection}` : '');

/**
 * Departures a feed sends with only their platform's stop id (IDS JMK, DPMP, DÚK where Portabo names no post), given that platform's
 * code from the stop list, or, for a platform without one, the direction it serves.
 */
export const withStopPlatforms = (departures: Departure[], model: StopModel | null | undefined): Departure[] =>
    mapStable(departures, dep => {
        const platformId = dep.platformStopId ?? dep.stopId;
        if (dep.platform || !platformId || !model) return dep;
        const stop = model.byId.get(platformId);
        if (stop?.kind !== 'platform') return dep;
        if (stop.code) return { ...dep, platform: stop.code };
        if (stop.direction) return { ...dep, platformDirection: stop.direction };
        return dep;
    });

/**
 * Departures a feed sends with only their platform's code (PID, DÚK), given that platform's stop id: the one of
 * that code at the station they were asked for by (`departuresRequestId`).
 */
export const withPlatformIds = (departures: Departure[], model: StopModel | null | undefined): Departure[] =>
    mapStable(departures, dep => {
        if (!dep.platform || dep.platformStopId || !dep.stopId || !model || model.byId.get(dep.stopId)?.kind === 'platform') return dep;
        const { station } = parseStopRequest(dep.stopId);
        const coded = model.stationsById.get(station ?? dep.stopId)?.platforms.filter(p => p.code === dep.platform) ?? [];
        return coded.length === 1 ? { ...dep, platformStopId: coded[0]!.id } : dep;
    });

type PlatformName = Pick<Departure, 'platform' | 'platformDirection'>;

/** Every id a platform's departures may name it by. */
const idsOf = (platform: Platform): string[] => [platform.id, ...(platform.aliases ?? [])];

/**
 * Tells whether a board's departure and a neighbour's leave from one of `pairs`. An equal code alone proves nothing,
 * as each network numbers its platforms itself; only the board's own may be known by its code, where its feed sends no id.
 */
export const sharedPlatformTest = (pairs: ReadonlyArray<readonly [Platform, Platform]>) => {
    const ownIds = new Map<string, Set<string>>();
    const ownCodes = new Map<string, Set<string>>();
    for (const [own, other] of pairs) {
        for (const id of idsOf(other)) {
            const ids = getOrCreate(ownIds, id, () => new Set<string>());
            for (const ownId of idsOf(own)) ids.add(ownId);
            if (own.code) getOrCreate(ownCodes, id, () => new Set<string>()).add(own.code);
        }
    }
    return (own: Departure, other: Departure): boolean => {
        const otherId = other.platformStopId ?? other.stopId;
        if (!otherId) return false;
        const ownId = own.platformStopId ?? own.stopId;
        if (ownId && ownIds.get(otherId)?.has(ownId)) return true;
        return !own.platformStopId && !!own.platform && (ownCodes.get(otherId)?.has(own.platform) ?? false);
    };
};

const platformKeyOf = (city: string | undefined, platformId: string) => `${city ?? ''}|${platformId}`;

/**
 * Two networks' departures at a stop they share, named by one platform scheme: each pair of platforms
 * standing on one spot (`pairs`, the board's own first, a platform's best match before its others) takes the
 * board's code, else the neighbour's, else a direction. A neighbour's departure joins its platform's name;
 * the board's own keeps any platform its feed sends.
 */
export const withSharedPlatforms = (departures: Departure[], pairs: ReadonlyArray<readonly [Platform, Platform]>): Departure[] => {
    if (pairs.length === 0) return departures;
    const names = new Map<string, PlatformName>();
    for (const [own, other] of pairs) {
        const code = own.code ?? other.code;
        const direction = own.direction ?? other.direction;
        const name: PlatformName | null = code ? { platform: code } : direction ? { platformDirection: direction } : null;
        if (!name) continue;
        for (const platform of [own, other]) {
            for (const id of idsOf(platform)) {
                const key = platformKeyOf(platform.city, id);
                if (!names.has(key)) names.set(key, name);
            }
        }
    }
    return mapStable(departures, dep => {
        const platformId = dep.platformStopId ?? dep.stopId;
        const name = platformId ? names.get(platformKeyOf(dep.city, platformId)) : undefined;
        if (!name || (!dep.city && dep.platform)) return dep;
        if (dep.platform === name.platform && dep.platformDirection === name.platformDirection) return dep;
        const { platform: _platform, platformDirection: _direction, ...rest } = dep;
        return { ...rest, ...name };
    });
};
