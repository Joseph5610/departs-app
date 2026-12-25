import { describe, expect, it } from 'vitest';
import { detailCityOf, matchRoutePath, withCitySegment } from './routes';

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
