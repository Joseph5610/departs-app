import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MIN, NOW, at, departure, stopModel } from '@/test/factories';
import { computeDelayStats, departuresByStop, favoriteKey, favoriteKeysAt, favoritesFirst, filterDepartures, groupDepartures, groupsHidingTrips, platformSections, sectionPreview, sectionsHidingTrips, sectionGroupId, withStopPlatforms, isMetroClosed, leaveInMinutes, offeredWalkMins, otherPlatform, favoriteLinesIn, favoriteLinesByStop, lineGroupsInOrder, favoriteLineNames, favoritesView, openingFavoritesTab, moveShown, restoreAt, nextDeparturesOf, nextByDirection, glanceDirections, homeFavoriteStops, upcomingDepartures, reorderShown, withDelayDeltas } from './index';

// AGENTS.md: metro departures group by line + direction, since each direction of A/B/C is its own platform.
describe('groupDepartures', () => {
    it('splits a metro line into one group per direction', () => {
        const groups = groupDepartures([
            departure({ tripId: 'a1', line: 'A', type: 'metro', directionId: '0', headsign: 'Depo Hostivař' }),
            departure({ tripId: 'a2', line: 'A', type: 'metro', directionId: '1', headsign: 'Nemocnice Motol' }),
            departure({ tripId: 'a3', line: 'A', type: 'metro', directionId: '0', headsign: 'Depo Hostivař', scheduled: at(8 * MIN), timestamp: at(8 * MIN) }),
        ], 'line');

        expect(groups.map((g) => [g.lineGroupId, g.subGroups.map((s) => s.departures.map((d) => d.tripId))])).toEqual([
            ['A-0', [['a1', 'a3']]],
            ['A-1', [['a2']]],
        ]);
    });

    // Feeds sometimes flip direction_id within one headsign; those must not show as two separate rows.
    it('merges direction ids that share a headsign', () => {
        const groups = groupDepartures([
            departure({ tripId: 't1', directionId: '0', headsign: 'Bílá Hora' }),
            departure({ tripId: 't2', directionId: '1', headsign: 'Bílá Hora', scheduled: at(9 * MIN), timestamp: at(9 * MIN) }),
        ], 'line');

        expect(groups).toHaveLength(1);
        expect(groups[0].subGroups[0].departures.map((d) => d.tripId)).toEqual(['t1', 't2']);
    });

    it('sorts by mode then natural line number, or purely by time', () => {
        const deps = [
            departure({ tripId: 'bus', line: '136', type: 'bus', scheduled: at(1 * MIN), timestamp: at(1 * MIN) }),
            departure({ tripId: 't22', line: '22', type: 'tram', scheduled: at(2 * MIN), timestamp: at(2 * MIN) }),
            departure({ tripId: 't9', line: '9', type: 'tram', scheduled: at(3 * MIN), timestamp: at(3 * MIN) }),
            departure({ tripId: 'metro', line: 'B', type: 'metro', scheduled: at(4 * MIN), timestamp: at(4 * MIN) }),
        ];

        expect(groupDepartures(deps, 'line').map((g) => g.line)).toEqual(['B', '9', '22', '136']);
        expect(groupDepartures(deps, 'departure').map((g) => g.line)).toEqual(['136', '22', '9', 'B']);
    });
});

describe('favoritesFirst', () => {
    it('pins favourite line directions on top and leads their line with the favourite direction', () => {
        const groups = groupDepartures([
            departure({ tripId: 'x', line: '9', headsign: 'Spojovací', scheduled: at(1 * MIN), timestamp: at(1 * MIN) }),
            departure({ tripId: 'y', line: '22', directionId: '0', headsign: 'Bílá Hora' }),
            departure({ tripId: 'z', line: '22', directionId: '0', headsign: 'Vypich', scheduled: at(2 * MIN), timestamp: at(2 * MIN) }),
        ], 'departure');

        const pinned = favoritesFirst(groups, new Set([favoriteKey('22', 'Bílá Hora')]));

        expect(pinned.map((g) => [g.line, g.subGroups.map((s) => s.headsign)])).toEqual([
            ['22', ['Bílá Hora', 'Vypich']],
            ['9', ['Spojovací']],
        ]);
    });

    it('leaves a neighbouring network\'s line of a pinned name where it is', () => {
        const groups = groupDepartures([
            departure({ tripId: 'x', line: '9', headsign: 'Spojovací', scheduled: at(1 * MIN), timestamp: at(1 * MIN) }),
            departure({ tripId: 'y', line: '22', headsign: 'Bílá Hora', city: 'duk' }),
        ], 'departure');

        const pinned = favoritesFirst(groups, new Set([favoriteKey('22', 'Bílá Hora')]));

        expect(pinned.map((g) => g.line)).toEqual(['9', '22']);
    });
});

describe('filterDepartures', () => {
    it('filters a neighbouring network\'s line apart from the board\'s own line of its name', () => {
        const deps = [departure({ tripId: 'own', line: '4' }), departure({ tripId: 'duk', line: '4', city: 'duk' })];

        expect(filterDepartures(deps, '4', false, false).filtered.map(d => d.tripId)).toEqual(['own']);
        expect(filterDepartures(deps, 'duk:4', false, false).filtered.map(d => d.tripId)).toEqual(['duk']);
    });

    it('reports a vehicle filter as applied even when every departure passes it', () => {
        const deps = [departure({ tripId: 'a', is_wheelchair_accessible: true }), departure({ tripId: 'b', is_wheelchair_accessible: true })];
        expect(filterDepartures(deps, null, false, true)).toMatchObject({ filtered: deps, byAirConditioning: false, byAccessibility: true });
        expect(filterDepartures(deps, null, false, false)).toMatchObject({ byAirConditioning: false, byAccessibility: false });
    });

    it('does not report a vehicle filter as applied where the stop has no data for it', () => {
        const deps = [departure({ tripId: 'a', is_wheelchair_accessible: true })];
        expect(filterDepartures(deps, null, true, true)).toMatchObject({ filtered: deps, byAirConditioning: false, byAccessibility: true });
    });

    // A persisted "AC only" preference must not empty the board at a stop whose feed has no AC data.
    it('applies the AC preference only where some departure reports AC', () => {
        const noData = [departure({ tripId: 'a' }), departure({ tripId: 'b' })];
        expect(filterDepartures(noData, null, true, false).filtered).toHaveLength(2);

        const withData = [departure({ tripId: 'a', is_air_conditioned: true }), departure({ tripId: 'b', is_air_conditioned: false })];
        expect(filterDepartures(withData, null, true, false).filtered.map((d) => d.tripId)).toEqual(['a']);
    });

    it('matches the selected line case-insensitively', () => {
        const deps = [departure({ tripId: 'x', line: 'X9' }), departure({ tripId: 'n', line: '9' })];
        expect(filterDepartures(deps, 'x9', false, false).filtered.map((d) => d.tripId)).toEqual(['x']);
    });

});

describe('platformSections', () => {
    // A station board reads like its signs: one section per platform, so rows never repeat their platform.
    it('splits rows by platform in natural order, splitting a direction that leaves from two platforms', () => {
        const groups = groupDepartures([
            departure({ tripId: 'b1', line: '9', headsign: 'Řepy', platform: 'B' }),
            departure({ tripId: 'a1', line: '9', headsign: 'Řepy', platform: 'A', scheduled: at(2 * MIN), timestamp: at(2 * MIN) }),
            departure({ tripId: 'x', line: '176', headsign: 'Strahov', platform: '10' }),
            departure({ tripId: 'n', line: '20', headsign: 'Radlická' }),
        ], 'line');
        const sections = platformSections(groups, 'line');
        expect(sections.map(s => [s.platform, s.groups.flatMap(g => g.subGroups.flatMap(sub => sub.departures.map(d => d.tripId)))])).toEqual([
            ['10', ['x']],
            ['A', ['a1']],
            ['B', ['b1']],
            [null, ['n']],
        ]);
    });

    // Without platform codes (IDS JMK, DPMP) a station board reads by direction, as the stop signs do.
    it('names platforms without a code by direction, after the coded ones, one section per direction', () => {
        const groups = groupDepartures([
            departure({ tripId: 'g', line: '4', platformDirection: 'Grohova' }),
            departure({ tripId: 'c', line: '9', headsign: 'Lesná', platformDirection: 'Grohova' }),
            departure({ tripId: 'k', line: '12', headsign: 'Komárov', platformDirection: 'Komenského náměstí' }),
            departure({ tripId: '1', line: '6', headsign: 'Starý Lískovec', platform: '1' }),
        ], 'line');
        expect(platformSections(groups, 'line').map(s => [s.key, s.platform, s.direction])).toEqual([
            ['1', '1', null],
            ['→Grohova', null, 'Grohova'],
            ['→Komenského náměstí', null, 'Komenského náměstí'],
        ]);
    });

    // Sorted by departure, a row split off to another platform keeps its place by its own first departure there.
    it('sorts each section by its own departures and gives each part of a split row its own id', () => {
        const groups = groupDepartures([
            departure({ tripId: 'a9', line: '9', headsign: 'Řepy', platform: 'A', scheduled: at(MIN), timestamp: at(MIN) }),
            departure({ tripId: 'b9', line: '9', headsign: 'Řepy', platform: 'B', scheduled: at(10 * MIN), timestamp: at(10 * MIN) }),
            departure({ tripId: 'b5', line: '5', headsign: 'Barrandov', platform: 'B', scheduled: at(5 * MIN), timestamp: at(5 * MIN) }),
        ], 'departure');
        const [a, b] = platformSections(groups, 'departure');
        expect(b!.groups.map(g => g.line)).toEqual(['5', '9']);
        expect(a!.groups[0]!.subGroups[0]!.groupId).not.toBe(b!.groups[1]!.subGroups[0]!.groupId);
    });

    // A pinned direction leads its platform's section, so the section's preview never folds it away.
    it('puts favourite directions first in each section', () => {
        const groups = groupDepartures([
            departure({ tripId: 'n9', line: '9', headsign: 'Řepy', platform: 'A' }),
            departure({ tripId: 'n22', line: '22', headsign: 'Bílá Hora', platform: 'A' }),
        ], 'line');
        const [a] = platformSections(groups, 'line', new Set([favoriteKey('22', 'Bílá Hora')]));
        expect(a!.groups.map(g => g.line)).toEqual(['22', '9']);
    });
});

describe('withStopPlatforms', () => {
    const model = stopModel([{ id: 'S', name: 'Česká', platforms: [{ id: 'Z1', code: '1' }, { id: 'Z2', direction: 'Grohova' }] }]);

    // A GTFS city's station board names the station in stopId and the platform in platformStopId.
    it('fills the platform code, else the direction, from the departure\'s stop', () => {
        const deps = withStopPlatforms([
            departure({ tripId: 'a', stopId: 'S', platformStopId: 'Z1' }),
            departure({ tripId: 'b', stopId: 'S', platformStopId: 'Z2' }),
        ], model);
        expect(deps.map(d => [d.platform, d.platformDirection])).toEqual([['1', undefined], [undefined, 'Grohova']]);
    });

    it('returns the same list when nothing changes', () => {
        const deps = [departure({ tripId: 'a', platform: 'A', stopId: 'Z1' })];
        expect(withStopPlatforms(deps, model)).toBe(deps);
    });
});

describe('computeDelayStats', () => {
    // Only realtime departures within the stats window count; the trend follows the summed delay changes.
    it('averages realtime delays in the window and reports a worsening trend', () => {
        const stats = computeDelayStats([
            departure({ tripId: 'a', delay: 120, delayDelta: 60 }),
            departure({ tripId: 'b', delay: 240, delayDelta: 30 }),
            departure({ tripId: 'no-rt', delay: null }),
            departure({ tripId: 'far', delay: 3600, timestamp: at(45 * MIN) }),
        ], NOW);

        expect(stats).toEqual({ averageDelayMin: 3, trend: 'worsening', sampleSize: 2 });
    });

    it('returns null without any realtime departure', () => {
        expect(computeDelayStats([departure({ delay: null })], NOW)).toBeNull();
    });
});

describe('withDelayDeltas', () => {
    beforeEach(() => {
        vi.useFakeTimers();
        vi.setSystemTime(NOW);
    });
    afterEach(() => vi.useRealTimers());

    // Matched on trip + scheduled time, so the same trip at another stop time is a different row.
    it('reports how much a delay moved since the previous fetch', () => {
        const previous = [departure({ delay: 60, lastDelayUpdate: NOW - 2 * MIN })];
        const [changed] = withDelayDeltas([departure({ delay: 150 })], previous, NOW - MIN);
        const [same] = withDelayDeltas([departure({ delay: 60 })], previous, NOW - MIN);
        const [unseen] = withDelayDeltas([departure({ delay: 60, scheduled: at(20 * MIN) })], previous, NOW - MIN);

        expect(changed).toMatchObject({ delayDelta: 90, lastDelayUpdate: NOW });
        expect(same).toMatchObject({ delayDelta: undefined, lastDelayUpdate: NOW - 2 * MIN });
        expect(unseen).toMatchObject({ delayDelta: undefined, lastDelayUpdate: undefined });
    });
});

describe('pinned lines', () => {
    const favorites = [
        { city: 'prague', stopId: 'U1', line: '22', headsign: 'Bílá Hora' },
        { city: 'brno', stopId: 'U1', line: '9', headsign: 'Lesná' },
        { city: 'prague', stopId: 'U2', line: '9', headsign: 'Spojovací' },
    ];

    // The panel shows one city's pins; reordering them must not move another city's.
    it('reorders the shown pins into their own slots, leaving the hidden ones in place', () => {
        const [bilaHora, lesna, spojovaci] = favorites;
        expect(reorderShown(favorites, [spojovaci, bilaHora])).toEqual([spojovaci, lesna, bilaHora]);
    });

    it('moves a pin one place with the keyboard, stopping at either end', () => {
        const [a, b, c] = favorites;
        expect(moveShown(favorites, c, -1)).toEqual([a, c, b]);
        expect(moveShown(favorites, a, -1)).toBe(favorites);
    });

    // Undoing an unpin puts the pin back where it was, not at the end.
    it('restores removed pins at their old places, skipping any pinned again', () => {
        const same = (a: string, b: string) => a === b;
        expect(restoreAt(['b', 'd'], [{ item: 'a', index: 0 }, { item: 'c', index: 2 }], same)).toEqual(['a', 'b', 'c', 'd']);
        const list = ['a', 'b'];
        expect(restoreAt(list, [{ item: 'a', index: 1 }], same)).toBe(list);
    });

    // A stored list can repeat an id; reordering must never write an empty slot, which would void the whole list.
    it('keeps a repeated pin in place rather than leaving a slot empty', () => {
        expect(reorderShown(['S1', 'S2', 'S1'], ['S2', 'S1'])).toEqual(['S2', 'S1', 'S1']);
    });

    it('groups pinned lines by stop in the order their stop first appears', () => {
        const fav = (stopId: string, line: string) => ({ city: 'prague', stopId, line, headsign: 'X' });
        const [a1, b1, a2] = [fav('A', '1'), fav('B', '2'), fav('A', '3')];
        expect(favoriteLinesByStop([a1, b1, a2])).toEqual([{ stopId: 'A', lines: [a1, a2] }, { stopId: 'B', lines: [b1] }]);
    });

    // Editing keeps each stop's lines together, so the stored order is what the grouped list shows.
    it('flattens line groups in a new stop order, or with one stop\'s lines reordered', () => {
        const fav = (stopId: string, line: string) => ({ city: 'prague', stopId, line, headsign: 'X' });
        const [a1, b1, a2] = [fav('A', '1'), fav('B', '2'), fav('A', '3')];
        const groups = favoriteLinesByStop([a1, b1, a2]);
        expect(lineGroupsInOrder(groups, ['B', 'A'])).toEqual([b1, a1, a2]);
        expect(lineGroupsInOrder(groups, ['A', 'B'], { stopId: 'A', lines: [a2, a1] })).toEqual([a2, a1, b1]);
    });

    it('lists only this city\'s pinned lines', () => {
        expect(favoriteLinesIn(favorites, 'brno')).toEqual([favorites[1]]);
    });

    it('lists only the open tab, even when it is empty', () => {
        const lines = [favorites[0]];
        expect(favoritesView(lines, ['S1'], 'stops')).toEqual({ lines: [], stops: ['S1'] });
        expect(favoritesView(lines, [], 'stops')).toEqual({ lines: [], stops: [] });
    });

    it('opens on the stored tab unless only the other one has pins', () => {
        expect(openingFavoritesTab('lines', 0, 2)).toBe('stops');
        expect(openingFavoritesTab('stops', 1, 0)).toBe('lines');
        expect(openingFavoritesTab('stops', 0, 0)).toBe('stops');
        expect(openingFavoritesTab('lines', 1, 2)).toBe('lines');
    });

    it('returns the same list when the order is unchanged', () => {
        expect(reorderShown(favorites, [favorites[0], favorites[2]])).toBe(favorites);
    });

    // Stop ids repeat across networks, so a pin only counts in the city it was made in.
    it('keys only the pins of this stop in this city', () => {
        expect(favoriteKeysAt(favorites, 'prague', id => id === 'U1')).toEqual([favoriteKey('22', 'Bílá Hora')]);
    });

    it('lists a pinned line\'s next departures in its own direction, soonest first', () => {
        const next = nextDeparturesOf([
            departure({ tripId: 'later', timestamp: at(9 * MIN) }),
            departure({ tripId: 'other-way', headsign: 'Vypich', timestamp: at(1 * MIN) }),
            departure({ tripId: 'sooner', timestamp: at(2 * MIN) }),
        ], '22', 'Bílá Hora', 2);

        expect(next.map((d) => d.tripId)).toEqual(['sooner', 'later']);
    });
});

describe('nextByDirection', () => {
    const deps = [
        departure({ tripId: 'b-later', headsign: 'Vypich', timestamp: at(9 * MIN) }),
        departure({ tripId: 'a2', timestamp: at(6 * MIN) }),
        departure({ tripId: 'b', headsign: 'Vypich', timestamp: at(3 * MIN) }),
        departure({ tripId: 'a1', timestamp: at(1 * MIN) }),
        departure({ tripId: 'a3', timestamp: at(12 * MIN) }),
        departure({ tripId: 'gone', line: '9', timestamp: at(2 * MIN), isCanceled: true }),
    ];
    const trips = (rows: { line: string; headsign: string; departures: { tripId?: string }[] }[]) =>
        rows.map(r => [r.line, r.headsign, r.departures.map(d => d.tripId)]);

    it('lists the directions leaving soonest, each with its next departures, skipping cancelled trips', () => {
        expect(trips(nextByDirection(deps, null, 3, 2))).toEqual([
            ['22', 'Bílá Hora', ['a1', 'a2']],
            ['22', 'Vypich', ['b', 'b-later']],
        ]);
        expect(nextByDirection(deps, null, 1, 2)).toHaveLength(1);
    });

    // A pinned line with nothing coming still shows, so the card does not reshuffle as trips run out.
    it('keeps pinned lines in pin order, an idle one empty', () => {
        const pins = [{ line: '9', headsign: 'Bílá Hora' }, { line: '22', headsign: 'Vypich' }];
        expect(trips(nextByDirection(deps, pins, 3, 2))).toEqual([
            ['9', 'Bílá Hora', []],
            ['22', 'Vypich', ['b', 'b-later']],
        ]);
    });
});

describe('glanceDirections', () => {
    const dep = (tripId: string, minutes: number, headsign = 'Bílá Hora') => departure({ tripId, headsign, timestamp: at(minutes * MIN) });
    const trips = (rows: { departures: { tripId?: string }[] }[]) => rows.map(r => r.departures.map(d => d.tripId));

    // Cards side by side keep one height, so each shows the same number of rows.
    it('fills its slots across directions first, then with a direction\'s later departures', () => {
        expect(trips(glanceDirections([dep('a1', 1), dep('b1', 2, 'Vypich'), dep('a2', 5)], null, 2))).toEqual([['a1'], ['b1']]);
        expect(trips(glanceDirections([dep('a1', 1), dep('a2', 5), dep('a3', 9)], null, 2))).toEqual([['a1', 'a2']]);
    });

    it('keeps a pinned line with nothing coming as one empty slot', () => {
        const pins = [{ line: '9', headsign: 'X' }, { line: '22', headsign: 'Bílá Hora' }];
        expect(trips(glanceDirections([dep('a1', 1), dep('a2', 5)], pins, 2))).toEqual([[], ['a1']]);
        expect(trips(glanceDirections([dep('a1', 1), dep('a2', 5)], pins, 3))).toEqual([[], ['a1', 'a2']]);
    });
});

describe('homeFavoriteStops', () => {
    const fav = (stopId: string, line: string) => ({ city: 'prague', stopId, line, headsign: 'X' });
    const stop = (id: string) => ({ id });
    const lineStops = new Map([['A', stop('A')], ['B', stop('B')], ['A-old', stop('A')]]);
    const shape = (rows: ReturnType<typeof homeFavoriteStops<{ id: string }>>) =>
        rows.map(r => [r.stop?.id ?? null, r.lines?.map(l => l.line) ?? null, r.requestId]);

    it('lists stops with pinned lines first, then pinned stops not yet listed, up to the limit', () => {
        const groups = favoriteLinesByStop([fav('A', '1'), fav('B', '2')]);
        expect(shape(homeFavoriteStops(groups, lineStops, [stop('C'), stop('B')], 5))).toEqual([['A', ['1'], 'A'], ['B', null, 'B'], ['C', null, 'C']]);
        expect(homeFavoriteStops(groups, lineStops, [stop('C')], 2)).toHaveLength(2);
    });

    // An old and a new id of one station must not give the carousel two cards with the same key.
    it('merges lines pinned under different ids of one stop, keeping the first id for its departures', () => {
        const groups = favoriteLinesByStop([fav('A-old', '1'), fav('A', '2')]);
        expect(shape(homeFavoriteStops(groups, lineStops, [], 5))).toEqual([['A', ['1', '2'], 'A-old']]);
    });

    it('keeps lines whose stop no longer resolves, without a stop', () => {
        const groups = favoriteLinesByStop([fav('gone', '7')]);
        expect(shape(homeFavoriteStops(groups, lineStops, [], 5))).toEqual([[null, ['7'], 'gone']]);
    });
});

describe('groupsHidingTrips', () => {
    // A trip opened from a timeline, ridden or followed must be visible, not folded behind "more".
    it('names the groups whose collapsed rows hide a marked trip', () => {
        const deps = Array.from({ length: 6 }, (_, i) => departure({ tripId: `t${i}`, scheduled: at(i * MIN), timestamp: at(i * MIN) }));
        const groups = groupDepartures(deps, 'line');

        expect(groupsHidingTrips(groups, new Set(['t5']))).toEqual([groups[0].subGroups[0].groupId]);
        expect(groupsHidingTrips(groups, new Set(['t0']))).toEqual([]);
    });
});

describe('isMetroClosed', () => {
    // Prague metro closes 0–5 in Prague time, whatever zone the device is set to.
    it('reads the closed hours in the city zone', () => {
        const at = Date.parse('2026-10-07T00:30:00+02:00');
        expect(isMetroClosed(at, 'Europe/Prague', [0, 5])).toBe(true);
        expect(isMetroClosed(at, 'Europe/London', [0, 5])).toBe(false);
        expect(isMetroClosed(at, 'Europe/Prague', null)).toBe(false);
    });
});

describe('favoriteLineNames', () => {
    // A disruption matters to a rider on a pinned line or on any line serving a pinned stop.
    it('collects pinned lines and the lines of pinned stops', () => {
        const stop = (lines: string[]) => ({ lines: lines.map(name => ({ name, type: 'tram' as const, route_color: '#000' })) });
        const names = favoriteLineNames([{ city: 'prague', stopId: 'x', line: '17', headsign: 'Libuš' }], [stop(['9', '22']), stop(['22'])]);
        expect([...names].sort()).toEqual(['17', '22', '9']);
    });
});

describe('sectionPreview', () => {
    const groups = groupDepartures(['1', '2', '3', '4', '5'].map(line => departure({ tripId: `t${line}`, line })), 'line');

    // A large station lists a few lines per platform; the rest wait behind "more lines".
    it('shows the first lines and counts the rest', () => {
        const { shown, hidden } = sectionPreview(groups, 3);
        expect(shown.map(g => g.line)).toEqual(['1', '2', '3']);
        expect(hidden).toBe(2);
    });

    // A viewed or ridden trip must never be folded away: its section opens.
    it('names the sections whose folded lines hold a marked trip', () => {
        const section = { key: 'A', platform: 'A', direction: null, metroLine: null, metroColor: null, groups };
        expect(sectionsHidingTrips([section], 3, new Set(['t5']))).toEqual([sectionGroupId('A')]);
        expect(sectionsHidingTrips([section], 3, new Set(['t1']))).toEqual([]);
    });
});

describe('platformSections metro', () => {
    // Each metro line numbers its own tracks: track 1 of B is not track 1 of C.
    it('gives each metro line its own section, ahead of the platforms', () => {
        const groups = groupDepartures([
            departure({ tripId: 'b1', line: 'B', type: 'metro', platform: '1', headsign: 'Zličín' }),
            departure({ tripId: 'c1', line: 'C', type: 'metro', platform: '1', headsign: 'Letňany' }),
            departure({ tripId: 't', line: '3', platform: 'A' }),
        ], 'line');
        expect(platformSections(groups, 'line').map(s => [s.metroLine, s.platform])).toEqual([['B', null], ['C', null], [null, 'A']]);
    });
});

describe('departuresByStop', () => {
    // A favourite asked for under its departures request id (a PID station's platforms) is shown under its own id.
    it('splits a multi-stop response back per stop, stops sharing a request sharing its departures', () => {
        const deps = [departure({ tripId: 'a', stopId: 'P1,P2' }), departure({ tripId: 'b', stopId: 'Q' })];
        const byStop = departuresByStop(deps, new Map([['S', 'P1,P2'], ['P1,P2', 'P1,P2'], ['Q', 'Q'], ['R', 'R']]));
        expect([...byStop].map(([id, list]) => [id, list.map(d => d.tripId)])).toEqual([['S', ['a']], ['P1,P2', ['a']], ['Q', ['b']]]);
    });
});

describe('leaveInMinutes', () => {
    it('counts whole minutes left after the walk, reaching 0 in the last minute before setting out', () => {
        const dep = departure({ timestamp: at(8 * MIN + 30_000) });
        expect(leaveInMinutes(dep, NOW, 5)).toBe(3);
        expect(leaveInMinutes(dep, NOW + 3 * MIN, 5)).toBe(0);
        expect(leaveInMinutes(dep, NOW + 4 * MIN, 5)).toBe(-1);
    });

    it('is null without a walk or for a cancelled departure', () => {
        expect(leaveInMinutes(departure({ timestamp: at(8 * MIN) }), NOW, 0)).toBeNull();
        expect(leaveInMinutes(departure({ timestamp: at(8 * MIN), isCanceled: true }), NOW, 5)).toBeNull();
    });
});

describe('offeredWalkMins', () => {
    it('keeps a walk the board offers and drops anything else to no walk', () => {
        expect(offeredWalkMins(5)).toBe(5);
        expect(offeredWalkMins(7)).toBe(0);
        expect(offeredWalkMins(Number.NaN)).toBe(0);
    });
});

describe('otherPlatform', () => {
    // Metro tracks lead the headsign in a circle, so the time line never repeats them.
    it('names a platform other than the board\'s own, never a metro track', () => {
        expect(otherPlatform(departure({ type: 'tram', platform: 'B' }), 'A')).toBe('B');
        expect(otherPlatform(departure({ type: 'tram', platform: 'A' }), 'A')).toBeNull();
        expect(otherPlatform(departure({ type: 'metro', platform: '1' }), 'A')).toBeNull();
        expect(otherPlatform(departure({ type: 'bus', platform: undefined }))).toBeNull();
    });
});

describe('upcomingDepartures', () => {
    // A stop's response still carries departures that left minutes ago; sharing must skip them as the board does.
    it('skips departures gone longer than the board keeps them, then takes the soonest', () => {
        const gone = departure({ line: '108', timestamp: at(-5 * MIN) });
        const leaving = departure({ line: '84', timestamp: at(-0.5 * MIN) });
        const next = departure({ line: '44', timestamp: at(4 * MIN) });
        const later = departure({ line: '108', timestamp: at(11 * MIN) });
        expect(upcomingDepartures([later, gone, next, leaving], NOW, 2).map(d => d.line)).toEqual(['84', '44']);
    });
});
