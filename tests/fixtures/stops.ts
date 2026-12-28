import type { Page } from '@playwright/test';
import { E2E_BUILD, mockDataBuilds } from './staticData';

type Pos = [number, number];

interface Route { name: string; type: string; route_color: string }
interface Station { id: string; name: string; pos: Pos }
interface Platform { id: string; aliases?: string[]; station: string; pos: Pos; code?: string; direction?: string; zones?: string[]; routes: string[] }
interface Entrance { id: string; station: string; name: string; pos: Pos }

/** A city's `stops.json`, and the `routes.json` entries its platforms name. */
export interface StopsFixture {
    stations: Station[];
    platforms: Platform[];
    entrances?: Entrance[];
    routes?: Record<string, Route>;
}

export const STOPS_FILE_URL = new RegExp(`/[^/]+/${E2E_BUILD}/stops\\.json$`);
const ROUTES_FILE_URL = new RegExp(`/[^/]+/${E2E_BUILD}/routes\\.json$`);

export const METRO_C: Record<string, Route> = { L993: { name: 'C', type: 'metro', route_color: 'C0115E' } };

/** Hlavní nádraží with its one platform `U1111Z1P` (C), served by metro C unless `routes` says otherwise. */
export const hlavniNadrazi = (routes: Record<string, Route> = METRO_C): StopsFixture => ({
    stations: [{ id: 'U1111', name: 'Hlavní nádraží', pos: [14.4332, 50.0831] }],
    platforms: [{ id: 'U1111Z1P', station: 'U1111', pos: [14.4332, 50.0831], code: 'C', zones: ['P'], routes: Object.keys(routes) }],
    routes,
});

/** Stations of one platform each, named `station-<platform id>`. */
export const singlePlatformStations = (stops: Array<{ id: string; name: string; pos: Pos; routes?: string[] }>): Pick<StopsFixture, 'stations' | 'platforms'> => ({
    stations: stops.map(({ id, name, pos }) => ({ id: `station-${id}`, name, pos })),
    platforms: stops.map(({ id, pos, routes = [] }) => ({ id, station: `station-${id}`, pos, zones: ['P'], routes })),
});

/** Serves `stops` as the city's `stops.json`, with its `routes.json`. */
export async function mockStops(page: Page, { stations, platforms, entrances = [], routes = {} }: StopsFixture): Promise<void> {
    await mockDataBuilds(page);
    const json = (body: unknown) => ({ headers: { 'Access-Control-Allow-Origin': '*' }, status: 200, contentType: 'application/json', body: JSON.stringify(body) });
    await page.route(STOPS_FILE_URL, route => route.fulfill(json({ version: 1, stations, platforms, entrances })));
    await page.route(ROUTES_FILE_URL, route => route.fulfill(json(routes)));
}

const json = (body: unknown) => ({ headers: { 'Access-Control-Allow-Origin': '*' }, status: 200, contentType: 'application/json', body: JSON.stringify(body) });

/** Serves `stops` as `city`'s own `stops.json` and `routes.json`, beside other cities' (register after `mockStops`, which serves every city). */
export async function mockCityStops(page: Page, city: string, { stations, platforms, entrances = [], routes = {} }: StopsFixture): Promise<void> {
    await mockDataBuilds(page);
    await page.route(new RegExp(`/${city}/${E2E_BUILD}/stops\\.json$`), route => route.fulfill(json({ version: 1, stations, platforms, entrances })));
    await page.route(new RegExp(`/${city}/${E2E_BUILD}/routes\\.json$`), route => route.fulfill(json(routes)));
}

export const COVERAGE_CELL = 0.05;
/** The platforms `mockCoverage` puts in each cell. */
export const COVERAGE_COUNT = 50;

/** Serves `city`'s `coverage.json` with stops in the cells holding `positions`, so the map counts the network as in view there. */
export async function mockCoverage(page: Page, city: string, ...positions: Pos[]): Promise<void> {
    const cells = Object.fromEntries(positions.map(([lng, lat]) => [`${Math.floor(lng / COVERAGE_CELL)}|${Math.floor(lat / COVERAGE_CELL)}`, COVERAGE_COUNT]));
    await mockDataBuilds(page);
    await page.route(new RegExp(`/${city}/${E2E_BUILD}/coverage\\.json$`), route => route.fulfill(json({ cell: COVERAGE_CELL, cells })));
}

/** The stops two networks share: pairs of station and platform ids, in `networks` order. */
export interface PlaceLinksFixture {
    networks: [string, string];
    stations: Array<[string, string]>;
    platforms: Array<[string, string]>;
    /** Lines both run: `[mode, name, name]`. */
    lines?: Array<[string, string, string]>;
    /** Coverage cells where a network has only shared stations, and only shared platforms, with their counts, in `networks` order. */
    covered?: [CoveredCellsFixture, CoveredCellsFixture];
}

interface CoveredCellsFixture { stations: Record<string, number>; platforms: Record<string, number> }

/** Serves `links` as `places/places.json`. */
export async function mockPlaces(page: Page, ...links: PlaceLinksFixture[]): Promise<void> {
    await page.route(new RegExp(`/places/${E2E_BUILD}/places\\.json$`), route => route.fulfill(json({ version: 1, links })));
}
