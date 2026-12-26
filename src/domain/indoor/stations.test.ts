import { describe, expect, it } from 'vitest';
import type { IndoorIndex } from '@/types';
import { activeIndoorStation, adjacentIndoorLevel, shownIndoorLevel } from './stations';
import { indoorLevelToken, toIndoorMap } from './mapFeatures';

const INDEX: IndoorIndex = {
    version: 4,
    stations: {
        mustek: { name: 'Můstek', levels: [-5, -3, 1], bbox: [14.4219, 50.0819, 14.4266, 50.0849], v: 'a' },
        muzeum: { name: 'Muzeum', levels: [-2, -1], bbox: [14.4280, 50.0780, 14.4335, 50.0810], v: 'b' },
    },
};

/** A phone's view (~250 × 500 m) around a point. */
const phoneAt = (lng: number, lat: number): [number, number, number, number] => [lng - 0.0018, lat - 0.0023, lng + 0.0018, lat + 0.0023];

describe('activeIndoorStation', () => {
    it('picks the plan on screen', () => {
        expect(activeIndoorStation(INDEX, [14.4230, 50.0825, 14.4250, 50.0845], null)).toBe('mustek');
    });

    // On Václavské náměstí both plans touch the screen; the one nearer its centre wins, so one plan shows at a time.
    it('picks the plan nearest the screen centre when several are on screen', () => {
        expect(activeIndoorStation(INDEX, [14.4250, 50.0790, 14.4310, 50.0825], null)).toBe('muzeum');
        expect(activeIndoorStation(INDEX, [14.4220, 50.0800, 14.4290, 50.0840], null)).toBe('mustek');
    });

    it('is null without a plan on screen', () => {
        expect(activeIndoorStation(INDEX, [14.40, 50.06, 14.41, 50.07], 'mustek')).toBeNull();
    });

    // Two stations' plans must not swap back and forth on small moves.
    it('keeps the shown plan on moves around the middle between two stations', () => {
        const [west, south, east, north] = phoneAt(14.4275, 50.0810);
        for (const shown of ['mustek', 'muzeum']) {
            for (const [dLng, dLat] of [[0, 0], [0.0004, -0.0003], [-0.0004, 0.0003]] as const) {
                expect(activeIndoorStation(INDEX, [west + dLng, south + dLat, east + dLng, north + dLat], shown)).toBe(shown);
            }
        }
    });

    it('moves on to a station once the map is over it', () => {
        expect(activeIndoorStation(INDEX, phoneAt(14.4307, 50.0795), 'mustek')).toBe('muzeum');
        expect(activeIndoorStation(INDEX, phoneAt(14.4242, 50.0834), 'muzeum')).toBe('mustek');
    });

    it('chooses anew when the shown plan left the screen or the index', () => {
        expect(activeIndoorStation(INDEX, [14.4270, 50.0785, 14.4300, 50.0815], 'mustek')).toBe('muzeum');
        expect(activeIndoorStation(INDEX, phoneAt(14.4242, 50.0834), 'gone')).toBe('mustek');
    });
});

describe('shownIndoorLevel', () => {
    it('keeps the picked floor', () => {
        expect(shownIndoorLevel([-5, -3, 1], -5, 0)).toBe(-5);
    });

    it('ignores a picked floor a newer plan no longer has', () => {
        expect(shownIndoorLevel([-1, 0], -5, 0)).toBe(0);
    });

    it('opens on street level, else the floor nearest it, the upper one on a tie', () => {
        expect(shownIndoorLevel([-3, 0, 1], undefined, 0)).toBe(0);
        expect(shownIndoorLevel([-5, -3], undefined, 0)).toBe(-3);
        expect(shownIndoorLevel([-1, 1], undefined, 0)).toBe(1);
    });
});

describe('adjacentIndoorLevel', () => {
    it('steps to the next floor the plan has, skipping missing ones', () => {
        expect(adjacentIndoorLevel([-3, -1, 0, 1], -1, 'down')).toBe(-3);
        expect(adjacentIndoorLevel([-3, -1, 0, 1], -1, 'up')).toBe(0);
    });

    it('is null past the top or bottom floor', () => {
        expect(adjacentIndoorLevel([0, 1], 1, 'up')).toBeNull();
        expect(adjacentIndoorLevel([0, 1], 0, 'down')).toBeNull();
    });
});

describe('toIndoorMap', () => {
    it('tags each feature with tokens its floors can be filtered by', () => {
        const map = toIndoorMap({ type: 'FeatureCollection', features: [{ type: 'Feature', geometry: { type: 'Point', coordinates: [14.43, 50.08] }, properties: { k: 'elevator', lv: [-1, 0] } }] });
        expect(map.features[0]?.properties).toEqual({ k: 'elevator', lv: [-1, 0], lvs: ';-1;0;' });
        expect(map.features[0]?.properties?.lvs).toContain(indoorLevelToken(-1));
        expect(map.features[0]?.properties?.lvs).not.toContain(indoorLevelToken(1));
    });
});
