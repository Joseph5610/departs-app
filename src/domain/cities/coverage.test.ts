import { describe, expect, it } from 'vitest';
import type { NetworkCoverage } from '@/types';
import { findCityAt, findCityByLoaded, isCityVisible, stopsInBox, nearestCityCentreIn, fleetsInView, isViewTooWide, networksWithOwnStops, pickCity, prominentNetworks, viewCentre } from './coverage';
import type { Box } from '@/lib/geo';

const city = (slug: string, center: [number, number]) => ({ slug, center, bounds: [center[0] - 1, center[1] - 1, center[0] + 1, center[1] + 1] as [number, number, number, number] });

// One-degree cells: Prague's grid holds 1000 stops around 14|50, DÚK's 80 there (8 %) and 400 around 13|50.
const coverages = new Map<string, NetworkCoverage>([
    ['prague', { cell: 1, cells: { '14|50': 1000 } }],
    ['duk', { cell: 1, cells: { '14|50': 80, '13|50': 400 } }],
]);
const cities = [city('prague', [14.42, 50.08]), city('duk', [13.9, 50.5]), city('brno', [16.6, 49.2])];
const praha: Box = [14.1, 50.1, 14.9, 50.9];
const usti: Box = [13.1, 50.1, 13.9, 50.9];

// Kladno lies in both PID and DÚK; the selection only moves when the selected network nearly vanishes from view.
describe('stopsInBox', () => {
    const grid: NetworkCoverage = { cell: 0.01, cells: { '1442|5008': 30, '1443|5009': 12, '1700|4900': 5 } };

    it('counts the stops of the cells a view covers, from a street up to the whole world', () => {
        expect(stopsInBox(grid, [14.42, 50.08, 14.425, 50.085])).toBe(30);
        expect(stopsInBox(grid, [14.4, 50.0, 14.5, 50.1])).toBe(42);
        expect(stopsInBox(grid, [-180, -85, 180, 85])).toBe(47);
    });

    it('finds no stops in a view beside the network', () => {
        expect(stopsInBox(grid, [0, 0, 10, 10])).toBe(0);
    });
});

describe('pickCity', () => {
    it('keeps the selected network while it has a fair share of the stops in view', () => {
        expect(pickCity(cities, coverages, praha, 'duk')?.slug).toBe('duk');
        expect(pickCity(cities, new Map([...coverages, ['duk', { cell: 1, cells: { '14|50': 30 } }]]), praha, 'duk')?.slug).toBe('prague');
    });

    it('moves to the busiest network once the selected one has no stops in view', () => {
        expect(pickCity(cities, coverages, usti, 'prague')?.slug).toBe('duk');
    });

    it('keeps a selected network whose coverage has not loaded yet', () => {
        expect(pickCity(cities, coverages, usti, 'brno')?.slug).toBe('brno');
    });

    it('finds the network at a point, keeping the selected one where it runs a fair share', () => {
        expect(findCityAt(cities, coverages, [13.5, 50.5])?.slug).toBe('prague');
        expect(findCityAt(cities, coverages, [13.5, 50.5], 'duk')?.slug).toBe('duk');
    });

    it('keeps a selected network that never loaded only for a user inside its bounds', () => {
        expect(findCityByLoaded(cities, coverages, [16.6, 49.2], 'brno')?.slug).toBe('brno');
        expect(findCityByLoaded(cities, coverages, [13.5, 50.5], 'brno')?.slug).toBe('prague');
        expect(findCityByLoaded(cities, coverages, [20, 45], 'brno')).toBeUndefined();
    });
});

describe('prominentNetworks', () => {
    // South Moravia with a corner of PID by Kolín and the whole of Jihlava's small network.
    const grids = new Map<string, NetworkCoverage>([
        ['brno', { cell: 1, cells: { '16|49': 7600 } }],
        ['prague', { cell: 1, cells: { '15|49': 380, '14|50': 15000 } }],
        ['idzk', { cell: 1, cells: { '17|49': 4100 } }],
        ['jihlava', { cell: 1, cells: { '15|49': 200 } }],
    ]);
    const neighbours = ['prague', 'idzk', 'jihlava'];

    it('leaves out a large network the view shows only an edge of, not a small one it shows whole', () => {
        expect(prominentNetworks(neighbours, grids, 'brno', '49.1,15.1,49.9,17.9')).toEqual(['idzk', 'jihlava']);
    });

    it('takes the large one once the view holds a fair share of the stops from it', () => {
        expect(prominentNetworks(neighbours, grids, 'brno', '49.1,14.1,50.9,17.9')).toEqual(['prague', 'idzk', 'jihlava']);
    });
});

describe('networksWithOwnStops', () => {
    const grids = new Map<string, NetworkCoverage>([['duk', { cell: 1, cells: { '14|50': 3, '13|50': 400 } }]]);
    const ownStops = (view: string, covered?: Record<string, number>) => networksWithOwnStops(['duk'], grids, () => covered && new Map(Object.entries(covered)), view);

    it('leaves out a neighbour whose every stop in view the selected network has too', () => {
        expect(ownStops('50.1,14.1,50.9,14.9', { '14|50': 3 })).toEqual([]);
        expect(ownStops('0,-90,80,90', { '14|50': 3, '13|50': 400 })).toEqual([]);
    });

    it('keeps one with a stop of its own in view, or with no word of what is shared', () => {
        expect(ownStops('50.1,13.1,50.9,14.9', { '14|50': 3 })).toEqual(['duk']);
        expect(ownStops('50.1,14.1,50.9,14.9')).toEqual(['duk']);
    });

    it('keeps one whose stops there have changed since they were compared', () => {
        expect(ownStops('50.1,14.1,50.9,14.9', { '14|50': 2 })).toEqual(['duk']);
        expect(ownStops('0,-90,80,90', { '14|50': 2, '13|50': 400 })).toEqual(['duk']);
    });
});

describe('viewCentre', () => {
    it('is the middle of a south,west,north,east view, longitude first', () => {
        expect(viewCentre('49.0,16.0,49.5,17.5')).toEqual([16.75, 49.25]);
        expect(viewCentre(null)).toBeNull();
    });
});

describe('isViewTooWide', () => {
    it('is wider than the span over all of Czechia, not over a region', () => {
        expect(isViewTooWide('47.5,11.0,51.5,23.0', 5)).toBe(true);
        expect(isViewTooWide('49.0,16.0,49.5,17.5', 5)).toBe(false);
        expect(isViewTooWide(null, 5)).toBe(false);
    });
});

describe('fleetsInView', () => {
    // IDZK stops at Brno's main station and in Zlín, so its buses run the D1 past Šlapanice between them.
    const grids = new Map<string, NetworkCoverage>([
        ['brno', { cell: 0.05, cells: { '332|983': 900 } }],
        ['idzk', { cell: 0.05, cells: { '332|983': 5, '353|984': 300 } }],
        ['jihlava', { cell: 0.05, cells: { '311|988': 300 } }],
    ]);
    const networks = [city('brno', [16.6, 49.2]), city('idzk', [17.67, 49.23]), city('jihlava', [15.59, 49.4]), city('presov', [21.24, 49.0])];

    it('takes a network whose stops lie on both sides of the view, though none in it', () => {
        expect(fleetsInView(networks, grids, ['brno'], '49.15,16.70,49.22,16.84')).toEqual(['brno', 'idzk']);
    });

    it('takes a network with no ground in common with the selected one once the view reaches it', () => {
        expect(fleetsInView(networks, grids, ['brno'], '49.10,15.40,49.50,16.70')).toEqual(['brno', 'idzk', 'jihlava']);
    });

    it('keeps the selected network alone where no other reaches, or before the map has a view', () => {
        expect(fleetsInView(networks, grids, ['presov'], '48.9,21.1,49.1,21.4')).toEqual(['presov']);
        expect(fleetsInView(networks, grids, ['brno'], null)).toEqual(['brno']);
    });

    it('keeps an open trip\'s network beside the selected one wherever the map is', () => {
        expect(fleetsInView(networks, grids, ['presov', 'idzk'], '48.9,21.1,49.1,21.4')).toEqual(['idzk', 'presov']);
        expect(fleetsInView(networks, grids, ['brno', 'brno'], null)).toEqual(['brno']);
    });
});

describe('nearestCityCentreIn', () => {
    // Zoomed out over an area no network covers, the city whose centre is nearest the view centre wins.
    it('picks the visible city centre nearest the view centre', () => {
        expect(nearestCityCentreIn(cities, [12, 48, 18, 51], [16, 49])?.slug).toBe('brno');
        expect(nearestCityCentreIn(cities, [0, 0, 1, 1], [0.5, 0.5])).toBeUndefined();
    });
});

describe('isCityVisible', () => {
    it('offers a hidden city only on a device that unlocked it', () => {
        expect(isCityVisible({ slug: 'presov', isHidden: true }, [])).toBe(false);
        expect(isCityVisible({ slug: 'presov', isHidden: true }, ['presov'])).toBe(true);
        expect(isCityVisible({ slug: 'prague' }, [])).toBe(true);
    });
});
