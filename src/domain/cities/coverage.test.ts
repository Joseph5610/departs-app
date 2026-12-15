import { describe, expect, it } from 'vitest';
import type { NetworkCoverage } from '@/types';
import { findCityAt, isCityVisible, stopsInBox, nearestCityCentreIn, neighbourNetworks, pickCity, type Box } from './coverage';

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
});

describe('neighbourNetworks', () => {
    // IDZK stops at Brno's main station; Jihlava's grid touches neither.
    const grids = new Map<string, NetworkCoverage>([
        ['brno', { cell: 0.05, cells: { '332|983': 900, '334|983': 40 } }],
        ['idzk', { cell: 0.05, cells: { '332|983': 5, '339|985': 7 } }],
        ['jihlava', { cell: 0.05, cells: { '311|988': 300 } }],
    ]);
    const networks = [city('brno', [16.6, 49.2]), city('idzk', [17.67, 49.23]), city('jihlava', [15.59, 49.4]), city('presov', [21.24, 49.0])];

    it('pairs the networks that have stops in a common cell, both ways', () => {
        expect(neighbourNetworks(networks, grids, 'brno')).toEqual(['idzk']);
        expect(neighbourNetworks(networks, grids, 'idzk')).toEqual(['brno']);
    });

    it('gives none to a network sharing no cell, or whose grid has not loaded', () => {
        expect(neighbourNetworks(networks, grids, 'jihlava')).toEqual([]);
        expect(neighbourNetworks(networks, grids, 'presov')).toEqual([]);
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
