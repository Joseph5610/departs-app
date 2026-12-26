import { describe, expect, it } from 'vitest';
import { findLines, type LineMetadata } from './lines';

const lines = (entries: Record<string, string>): ReadonlyMap<string, LineMetadata> =>
    new Map(Object.entries(entries).map(([name, route_color]) => [name, { type: 'bus', route_color }]));

describe('findLines', () => {
    const own = lines({ '22': '#A00', S5: '#C11' });
    const neighbours = [{ city: 'duk', lines: lines({ '802': '#0A0' }) }, { city: 'idzk', lines: lines({ S5: '#65B', '20': '#102' }) }];

    it('names a line only a neighbour runs with that network and its colour', () => {
        expect(findLines('802', own, neighbours)).toEqual({ names: ['802'], badges: [{ name: '802', type: 'bus', route_color: '#0A0' }], city: 'duk' });
    });

    it('takes a line both run as the region\'s', () => {
        const found = findLines('s5', own, neighbours);
        expect(found).toEqual({ names: ['S5'], badges: [{ name: 'S5', type: 'bus', route_color: '#C11' }] });
    });

    it('finds nothing for a line none of them runs, or for lines of two networks at once', () => {
        expect(findLines('999', own, neighbours)).toBeNull();
        expect(findLines('22,802', own, neighbours)).toBeNull();
    });
});
