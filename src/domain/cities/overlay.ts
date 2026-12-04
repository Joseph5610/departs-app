import type { StopModel } from '@/types';
import { FRONTEND_CITIES_CONFIG } from '@/config/cities';
import type { Box } from './coverage';

/** A neighbouring network's vehicles or stops, each tagged with its `city_slug` so opening one moves the selection there. */
export const tagCity = <T extends { features: { properties: object }[] }>(collection: T | null | undefined, city: string): T | null =>
    collection ? { ...collection, features: collection.features.map(f => ({ ...f, properties: { ...f.properties, city_slug: city } })) } : null;

/** The networks' collections as one; memoized on the collections themselves. */
export function concatCollections<T extends { features: unknown[] }>(...collections: Array<T | null>): T | null {
    const present = collections.filter((c): c is T => !!c && c.features.length > 0);
    if (present.length <= 1) return present[0] ?? null;
    return { ...present[0], features: present.flatMap(c => c.features) };
}

/** A neighbouring network's stops, each tagged with its `city` so opening one moves the selection there. */
export const stopsInCity = (model: StopModel | null | undefined, city: string): StopModel | null => model ? {
    ...model,
    city,
    stations: model.stations.map(s => ({ ...s, city })),
    platforms: model.platforms.map(p => ({ ...p, city })),
} : null;

/** A network's name as riders know it (`IDS JMK`, `IDZK`), its slug where it has none. */
export const networkLabelOf = (city: string): string => FRONTEND_CITIES_CONFIG[city]?.networkLabel ?? city;

/** The box framing every one of `boxes`, each `[west, south, east, north]`. */
export const unionBounds = (boxes: readonly Box[]): Box => [
    Math.min(...boxes.map(b => b[0])),
    Math.min(...boxes.map(b => b[1])),
    Math.max(...boxes.map(b => b[2])),
    Math.max(...boxes.map(b => b[3])),
];
