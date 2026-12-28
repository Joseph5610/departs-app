import { SHARED_GROUND } from '@/config/map';
import type { NetworkCoverage } from '@/types';

interface CityExtent {
    slug: string;
    bounds: [number, number, number, number];
}

/** `[west, south, east, north]` */
export type Box = [number, number, number, number];

/** Whether `box` overlaps a city's `bounds`, which frame the city itself rather than its whole network. */
export const overlapsBounds = ({ bounds: [minLng, minLat, maxLng, maxLat] }: CityExtent, [west, south, east, north]: Box): boolean =>
    west <= maxLng && east >= minLng && south <= maxLat && north >= minLat;

interface ParsedCoverage {
    cells: { x: number; y: number; count: number }[];
    extent: [number, number, number, number];
    total: number;
}

const parsed = new WeakMap<NetworkCoverage, ParsedCoverage>();

const parseCoverage = (coverage: NetworkCoverage): ParsedCoverage => {
    const cached = parsed.get(coverage);
    if (cached) return cached;
    const cells = Object.entries(coverage.cells).map(([key, count]) => {
        const [x, y] = key.split('|').map(Number);
        return { x, y, count };
    });
    const extent: ParsedCoverage['extent'] = [Infinity, Infinity, -Infinity, -Infinity];
    let total = 0;
    for (const { x, y, count } of cells) {
        total += count;
        extent[0] = Math.min(extent[0], x); extent[1] = Math.min(extent[1], y);
        extent[2] = Math.max(extent[2], x); extent[3] = Math.max(extent[3], y);
    }
    const result = { cells, extent, total };
    parsed.set(coverage, result);
    return result;
};

/** How many stops a network has in `box`, from its coverage grid, leaving out the `covered` cells still holding as many as given. */
export const stopsInBox = (coverage: NetworkCoverage, [west, south, east, north]: Box, covered?: ReadonlyMap<string, number>): number => {
    const { cell, cells } = coverage;
    const { cells: list, extent: [minX, minY, maxX, maxY] } = parseCoverage(coverage);
    // Clamped to the network's extent: a world-wide view would otherwise walk millions of empty cells.
    const x0 = Math.max(Math.floor(west / cell), minX), x1 = Math.min(Math.floor(east / cell), maxX);
    const y0 = Math.max(Math.floor(south / cell), minY), y1 = Math.min(Math.floor(north / cell), maxY);
    if (x0 > x1 || y0 > y1) return 0;
    let total = 0;
    if ((x1 - x0 + 1) * (y1 - y0 + 1) > list.length) {
        for (const { x, y, count } of list) if (x >= x0 && x <= x1 && y >= y0 && y <= y1 && covered?.get(`${x}|${y}`) !== count) total += count;
        return total;
    }
    for (let x = x0; x <= x1; x++) {
        for (let y = y0; y <= y1; y++) {
            const key = `${x}|${y}`;
            const count = cells[key] ?? 0;
            if (covered?.get(key) !== count) total += count;
        }
    }
    return total;
};

/**
 * The network to select for a view: `preferredSlug` while it keeps a fair share of the stops in
 * view, else the network with the most. A network whose coverage has not loaded is not picked, and
 * keeps the selection if it holds it. Undefined where no network has stops.
 */
export const pickCity = <T extends CityExtent>(cities: T[], coverages: ReadonlyMap<string, NetworkCoverage>, box: Box | ((coverage: NetworkCoverage) => Box), preferredSlug?: string): T | undefined => {
    let best: T | undefined;
    let bestCount = 0;
    let preferred: T | undefined;
    let preferredCount = 0;
    for (const city of cities) {
        const coverage = coverages.get(city.slug);
        if (!coverage) {
            if (city.slug === preferredSlug) preferred = city;
            continue;
        }
        const count = stopsInBox(coverage, typeof box === 'function' ? box(coverage) : box);
        if (city.slug === preferredSlug) { preferred = city; preferredCount = count; }
        if (count > bestCount) { best = city; bestCount = count; }
    }
    if (!preferred) return best;
    // Unknown coverage keeps the selection until it loads.
    if (!coverages.has(preferred.slug)) return preferred;
    return preferredCount > 0 && preferredCount >= bestCount * SHARED_GROUND.KEEP_SELECTED_SHARE ? preferred : best;
};

/** The network `[lng, lat]` belongs to, if any; `preferredSlug` wherever it runs a fair share of the stops. */
export const findCityAt = <T extends CityExtent>(cities: T[], coverages: ReadonlyMap<string, NetworkCoverage>, [lng, lat]: [number, number], preferredSlug?: string): T | undefined =>
    pickCity(cities, coverages, ({ cell }) => [lng - cell, lat - cell, lng + cell, lat + cell], preferredSlug);

/** The networks other than `selectedSlug` with stops inside `south,west,north,east` bounds. */
export const networksInView = (cities: CityExtent[], coverages: ReadonlyMap<string, NetworkCoverage>, selectedSlug: string, bounds: string): string[] => {
    const [south, west, north, east] = bounds.split(',').map(Number);
    return cities
        .filter(city => {
            const coverage = coverages.get(city.slug);
            return city.slug !== selectedSlug && !!coverage && stopsInBox(coverage, [west, south, east, north]) > 0;
        })
        .map(city => city.slug);
};

/** Those of `networks` (`networksInView`) with stops in the view outside the cells `coveredOf` them, where the selected network has all of theirs. */
export const networksWithOwnStops = (networks: readonly string[], coverages: ReadonlyMap<string, NetworkCoverage>, coveredOf: (slug: string) => ReadonlyMap<string, number> | undefined, bounds: string): string[] => {
    const [south, west, north, east] = bounds.split(',').map(Number);
    return networks.filter((slug) => {
        const coverage = coverages.get(slug);
        return !!coverage && stopsInBox(coverage, [west, south, east, north], coveredOf(slug)) > 0;
    });
};

/** Those of `networks` (`networksInView`) the `south,west,north,east` view shows a fair part of, not just an edge (`SHARED_GROUND.PROMINENT`). */
export const prominentNetworks = (networks: readonly string[], coverages: ReadonlyMap<string, NetworkCoverage>, selectedSlug: string, bounds: string): string[] => {
    const [south, west, north, east] = bounds.split(',').map(Number);
    const stopsOf = (slug: string) => {
        const coverage = coverages.get(slug);
        return coverage ? stopsInBox(coverage, [west, south, east, north]) : 0;
    };
    const counts = new Map(networks.map(slug => [slug, stopsOf(slug)]));
    const busiest = Math.max(stopsOf(selectedSlug), ...counts.values());
    const { OF_BUSIEST, OF_OWN } = SHARED_GROUND.PROMINENT;
    return networks.filter(slug => {
        const count = counts.get(slug) ?? 0;
        const coverage = coverages.get(slug);
        return !!coverage && (count >= busiest * OF_BUSIEST || count >= parseCoverage(coverage).total * OF_OWN);
    });
};

/** The box a network's stops span, `[west, south, east, north]`: its vehicles run anywhere in it, between its stops too. */
const coverageReach = (coverage: NetworkCoverage): Box => {
    const { cell } = coverage;
    const [minX, minY, maxX, maxY] = parseCoverage(coverage).extent;
    return [minX * cell, minY * cell, (maxX + 1) * cell, (maxY + 1) * cell];
};

const overlaps = ([w1, s1, e1, n1]: Box, [w2, s2, e2, n2]: Box): boolean => w1 <= e2 && e1 >= w2 && s1 <= n2 && n1 >= s2;

/** The middle `[lng, lat]` of a `south,west,north,east` view; null with no view yet. */
export const viewCentre = (view: string | null): [number, number] | null => {
    if (!view) return null;
    const [south, west, north, east] = view.split(',').map(Number);
    return [(west + east) / 2, (south + north) / 2];
};

/** Whether a `south,west,north,east` view spans more than `maxSpanDeg` of longitude: too far out to show vehicles. */
export const isViewTooWide = (bounds: string | null, maxSpanDeg: number): boolean => {
    if (!bounds) return false;
    const [, west, , east] = bounds.split(',').map(Number);
    return east - west > maxSpanDeg;
};

/**
 * The networks whose vehicles can be in the `south,west,north,east` view: the `shown` ones wherever it is, and every network
 * whose reach overlaps it (IDZK's buses on the D1 by Brno, Jihlava's beside Brno's, DÚK's lines in Prague),
 * sorted. Only the `shown` ones with no view yet.
 */
export const fleetsInView = (cities: CityExtent[], coverages: ReadonlyMap<string, NetworkCoverage>, shown: readonly string[], bounds: string | null): string[] => {
    const always = new Set(shown);
    if (!bounds) return [...always].sort();
    const [south, west, north, east] = bounds.split(',').map(Number);
    const view: Box = [west, south, east, north];
    const others = cities.filter(city => {
        const coverage = coverages.get(city.slug);
        return !always.has(city.slug) && !!coverage && overlaps(coverageReach(coverage), view);
    });
    return [...always, ...others.map(city => city.slug)].sort();
};

/** Whether a city is offered for picking: hidden ones only on a device that unlocked them with `?beta=<slug>`. */
export const isCityVisible = (city: { slug: string; isHidden?: boolean }, unlockedCities: readonly string[]): boolean =>
    !city.isHidden || unlockedCities.includes(city.slug);

/** The city whose centre lies in `box` closest to the view's centre, when no network has stops in view. */
export const nearestCityCentreIn = <T extends { center?: [number, number] }>(cities: T[], [west, south, east, north]: Box, [lng0, lat0]: [number, number]): T | undefined => {
    let nearest: T | undefined;
    let minDistance = Infinity;
    for (const city of cities) {
        if (!city.center) continue;
        const [lng, lat] = city.center;
        if (lng < west || lng > east || lat < south || lat > north) continue;
        const dist = (lng - lng0) ** 2 + (lat - lat0) ** 2;
        if (dist < minDistance) {
            minDistance = dist;
            nearest = city;
        }
    }
    return nearest;
};

/**
 * `findCityAt` for coverages that may never load: a selected network without one is kept only inside its
 * bounds, so a user elsewhere is not placed in it.
 */
export const findCityByLoaded = <T extends CityExtent>(cities: T[], coverages: ReadonlyMap<string, NetworkCoverage>, location: [number, number], selectedSlug: string): T | undefined => {
    const [lng, lat] = location;
    const selected = cities.find(city => city.slug === selectedSlug);
    const keepsSelected = coverages.has(selectedSlug) || (selected !== undefined && overlapsBounds(selected, [lng, lat, lng, lat]));
    return findCityAt(cities, coverages, location, keepsSelected ? selectedSlug : undefined);
};
