import { describe, expect, it } from 'vitest';
import { detailCityOf, matchRoutePath, regionPath, withCitySegment } from './routes';

describe('withCitySegment', () => {
    // Panning into another network re-homes the open URL without losing what it points at.
    it('swaps the city and keeps the rest of the path', () => {
        expect(withCitySegment('/prague/stop/U1040Z1P', 'duk')).toBe('/duk/stop/U1040Z1P');
        expect(withCitySegment('/', 'brno')).toBe('/brno');
    });
});

describe('detailCityOf', () => {
    // Only a stop or trip may belong to another network than the selected region.
    it('names the network of an open stop, trip or full-screen board, and of no other page', () => {
        expect(detailCityOf('/idzk/trip/VLAK-1/v2')).toBe('idzk');
        expect(detailCityOf('/duk/stop/2872-1')).toBe('duk');
        expect(detailCityOf('/IDZK/board/ST1')).toBe('idzk');
        expect(['/', '/brno', '/brno/stats', '/brno/favorites', '/prague/pos/1'].map(detailCityOf)).toEqual(Array(5).fill(null));
    });
});

describe('matchRoutePath', () => {
    it('decodes ids that carry reserved characters', () => {
        expect(matchRoutePath('/prague/stop/a%2Fb')).toMatchObject({ city: 'prague', stopId: 'a/b' });
    });
});

// The URL follows the region; Back to a page of the region left behind must not bring that region back.
describe('regionPath', () => {
    it('moves a page of another region to the selected one', () => {
        expect(regionPath('/brno', 'duk')).toBe('/duk');
        expect(regionPath('/brno/favorites', 'prague')).toBe('/prague/favorites');
        expect(regionPath('/brno/pos/1', 'duk')).toBe('/duk');
    });

    it('leaves another network\'s stop or trip open, and the region\'s own pages', () => {
        for (const path of ['/idzk/trip/T1', '/idzk/stop/S1', '/brno', '/brno/stats', '/brno/pos/1']) expect(regionPath(path, 'brno')).toBe(path);
    });

    it('shortens the default region\'s map to the root, which names no region', () => {
        expect(regionPath('/prague', 'prague')).toBe('/');
        expect(regionPath('/prague/', 'prague')).toBe('/');
        expect(regionPath('/brno', 'prague')).toBe('/');
        expect(regionPath('/', 'brno')).toBe('/');
    });

    it('leads from a city the app does not cover to the region', () => {
        expect(regionPath('/nowhere', 'brno')).toBe('/brno');
        expect(regionPath('/nowhere/stop/S1', 'prague')).toBe('/');
    });
});
