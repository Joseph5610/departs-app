import { describe, expect, it } from 'vitest';
import type { RouteType } from '@/types';
import { DEFAULT_LINE_RULES } from '@/config/cities';
import { departure, feeder } from '@/test/factories';
import { DEPARTURES_CONFIG } from '@/config/transit';
import { departureLines, distinctLines, lineChips, summarizeFeeders } from './lines';
import { visibleInGroup } from './grouping';

const chip = (name: string, type: RouteType, night?: boolean) => ({ name, type, route_color: '', night });

describe('lineChips', () => {
    // Night lines go after their mode's day lines; S/R lines count as trains.
    it('orders metro, trains, then modes with night lines last, one chip per line', () => {
        const chips = lineChips([
            chip('907', 'bus', true), chip('22', 'tram'), chip('S7', 'unknown'), chip('136', 'bus'),
            chip('91', 'tram', true), chip('B', 'metro'), chip('9', 'tram'), chip('22', 'tram'),
        ], DEFAULT_LINE_RULES);

        expect(chips.map((c) => c.name)).toEqual(['B', 'S7', '9', '22', '136', '91', '907']);
    });

    // A board built from departures tells its night lines from the routes file, by mode and name.
    it('flags a departure\'s line as night when its route is', () => {
        const routes = new Map([['bus|N89', { name: 'N89', type: 'bus' as const, route_color: '', night: true as const }]]);
        const lines = departureLines([departure({ line: 'N89', type: 'bus' }), departure({ line: 'N89', type: 'tram' })], () => routes);
        expect(lines.map(l => l.night)).toEqual([true, undefined]);
    });

    // Kladno: PID and DÚK may both run a bus `4` past one stop, each in its own colour.
    it('gives each network\'s line of one name a chip of its own', () => {
        const none = new Map();
        const lines = departureLines([
            departure({ line: '4', type: 'bus', route_color: '#007DA8' }),
            departure({ line: '4', type: 'bus', route_color: '#5E9E1F', city: 'duk' }),
            departure({ line: '4', type: 'bus', route_color: '#007DA8' }),
        ], () => none);

        expect(lineChips(lines, DEFAULT_LINE_RULES).map(chip => [chip.name, chip.city, chip.route_color])).toEqual([['4', undefined, '#007DA8'], ['4', 'duk', '#5E9E1F']]);
    });
});

describe('summarizeFeeders', () => {
    // A held minute or more is worth saying; missed feeders outrank a hold.
    it('lists missed feeders and the longest hold of a minute or more', () => {
        expect(summarizeFeeders([
            feeder({ line: '9', hold_s: 45 }),
            feeder({ line: '22', hold_s: 150 }),
            feeder({ line: '17', hold_s: 90 }),
            feeder({ line: '3', will_miss: true, hold_s: 400 }),
        ])).toMatchObject({ missed: ['3'], held: { line: '22' }, heldMinutes: 3 });

        expect(summarizeFeeders([feeder({ hold_s: 30 })])).toMatchObject({ missed: [], held: null });
    });
});

describe('distinctLines', () => {
    it('keeps the first colour of each line in first-seen order', () => {
        expect(distinctLines([{ line: '22', route_color: 'A' }, { line: '9' }, { line: '22', route_color: 'B' }])).toEqual([['22', 'A'], ['9', '']]);
    });
});

describe('visibleInGroup', () => {
    const deps = (n: number) => Array.from({ length: n }, (_, i) => departure({ tripId: `t${i}` }));
    const perGroup = DEPARTURES_CONFIG.VISIBLE_PER_GROUP;

    // An expand button for a single hidden row costs as much space as the row itself.
    it('shows a lone extra departure instead of hiding it behind a button', () => {
        expect(visibleInGroup(deps(perGroup + 1), false, false)).toMatchObject({ hiddenCount: 0, hasMore: false });
        expect(visibleInGroup(deps(perGroup + 2), false, false)).toMatchObject({ hiddenCount: 2, hasMore: true });
    });

    it('shows everything when expanded, and never offers more on a filtered board', () => {
        expect(visibleInGroup(deps(perGroup + 2), true, false)).toMatchObject({ hiddenCount: 0, hasMore: true });
        expect(visibleInGroup(deps(perGroup + 2), true, true)).toMatchObject({ hiddenCount: 0, hasMore: false });
    });
});
