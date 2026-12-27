import { describe, expect, it } from 'vitest';
import { findLines, type LineMetadata } from './lines';

const lines = (entries: Record<string, string>): ReadonlyMap<string, LineMetadata> =>
    new Map(Object.entries(entries).map(([name, route_color]) => [name, { type: 'bus', route_color }]));

describe('findLines', () => {
    const own = lines({ '22': '#A00', S5: '#C11' });
    const neighbours = [
        { city: 'duk', lines: lines({ '802': '#0A0', '22': '#0B0' }), isProminent: false },
        { city: 'idzk', lines: lines({ S5: '#65B', '20': '#102' }), isProminent: true },
    ];

    it('names a line only a neighbour runs with that network and its colour', () => {
        expect(findLines('802', own, neighbours)).toEqual({ names: ['802'], badges: [{ name: '802', type: 'bus', route_color: '#0A0' }], city: 'duk', alsoIn: [] });
    });

    it('takes a line both run as the region\'s and names the neighbour, whose vehicles the filter shows too', () => {
        const found = findLines('s5', own, neighbours);
        expect(found).toEqual({ names: ['S5'], badges: [{ name: 'S5', type: 'bus', route_color: '#C11' }], alsoIn: ['idzk'] });
    });

    // From the middle of Brno IDZK has a handful of stops in view and its line 7 is far away.
    it('does not name a neighbour the map shows only an edge of', () => {
        expect(findLines('22', own, neighbours)?.alsoIn).toEqual([]);
    });

    it('finds nothing for a line none of them runs, or for lines of two networks at once', () => {
        expect(findLines('999', own, neighbours)).toBeNull();
        expect(findLines('20,802', own, neighbours)).toBeNull();
    });
});
