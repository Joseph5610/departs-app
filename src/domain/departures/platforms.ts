import type { Departure, Platform, StopModel } from '@/types';
import { mapStable } from '@/lib/memoize';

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

type PlatformName = Pick<Departure, 'platform' | 'platformDirection'>;

const platformKeyOf = (city: string | undefined, platformId: string) => `${city ?? ''}|${platformId}`;

/**
 * Two networks' departures at a stop they share, named by one platform scheme: each pair of platforms
 * standing on one spot (`pairs`, the board's own first) takes the board's code, else the neighbour's,
 * else a direction. A neighbour's departure joins its platform's name; the board's own keeps any platform
 * its feed sends.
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
            for (const id of [platform.id, ...(platform.aliases ?? [])]) names.set(platformKeyOf(platform.city, id), name);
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
