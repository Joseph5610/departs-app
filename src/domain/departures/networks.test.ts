import { describe, expect, it } from 'vitest';
import { MIN, at, departure, stopModel } from '@/test/factories';
import type { Departure, Platform } from '@/types';
import { departureToOpen, boardNetworks, departuresOfNetwork, withNetworkDepartures, type NeighbourPlace } from './networks';
import { withPlatformIds, withSharedPlatforms } from './platforms';
import { groupDepartures } from './grouping';

const platform = (id: string, overrides: Partial<Platform> = {}): Platform =>
    ({ kind: 'platform', id, station: 'S', name: 'Brankovice,křiž.', pos: [17.13, 49.15], lines: [], ...overrides });

const train = (tripId: string, overrides: Parameters<typeof departure>[0] = {}) =>
    departure({ tripId, type: 'train', line: 'S91', headsign: 'Brno,hl.n.', scheduled: at(10 * MIN), timestamp: at(10 * MIN), ...overrides });

/** The board of `brno` with `other` at a place shared with `city`; `lines` are those both run, `mode|name`. */
const merge = (own: Departure[], other: Departure[], { city = 'idzk', platforms = [], lines = [], stopLines }: { city?: string; platforms?: NeighbourPlace['platforms']; lines?: string[]; stopLines?: Parameters<typeof withNetworkDepartures>[4] } = {}) => {
    const names = new Map(lines.map(line => [line, line.slice(line.indexOf('|') + 1)]));
    return withNetworkDepartures(own, other, 'brno', { city, platforms, lines: names, ownLines: names }, stopLines);
};

describe('withNetworkDepartures', () => {
    it('adds the neighbour\'s departures in time order, each tagged with its network', () => {
        const own = [departure({ tripId: 'own', timestamp: at(8 * MIN) })];
        const result = merge(own, [departure({ tripId: 'bus', line: '900', type: 'bus', timestamp: at(3 * MIN) })]);

        expect(result.map(d => [d.tripId, d.city])).toEqual([['bus', 'idzk'], ['own', undefined]]);
    });

    // Trains across the border are in both feeds, each network spelling headsign and line its own way (Uherské Hradiště).
    it('shows a trip both networks list once, as the board\'s own', () => {
        const own = [train('brno', { line: 'S5', headsign: 'Staré Město u Uherského Hradiště' })];
        const other = [train('idzk', { line: 'S5', headsign: 'St. Město u U.H.', scheduled: at(10 * MIN + 30_000) })];

        expect(merge(own, other).map(d => d.tripId)).toEqual(['brno']);
    });

    // 16:46 at Uherské Hradiště: IDZK's Sp5 is Brno's S5 to Staré Město; IDZK's S5 to Bojkovice is Brno's to Uherský Brod.
    it('pairs two trains leaving at once by their shared destination before their line', () => {
        const own = [train('brno-mesto', { line: 'S5', headsign: 'Staré Město u Uherského Hradiště' }), train('brno-brod', { line: 'S5', headsign: 'Uherský Brod' })];
        const other = [train('idzk-bojkovice', { line: 'S5', headsign: 'Bojkovice' }), train('idzk-mesto', { line: 'Sp5', headsign: 'St. Město u U.H.' })];

        expect(merge(own, other).map(d => [d.tripId, d.twin?.tripId])).toEqual([['brno-mesto', 'idzk-mesto'], ['brno-brod', 'idzk-bojkovice']]);
    });

    // The trip's panel offers the same train in the other network (Mělník: PID and DÚK both list R23).
    it('links a trip both networks list to the neighbour\'s copy', () => {
        const result = merge([train('pid')], [train('duk', { vehicleId: 'v1' })], { city: 'duk' });
        expect(result.map(d => d.twin)).toEqual([{ city: 'duk', tripId: 'duk', vehicleId: 'v1' }]);
    });

    it('takes the neighbour\'s live delay where only its copy carries one, keeping the board\'s own row', () => {
        const result = merge([train('brno', { delay: null })], [train('idzk', { line: 'Sp5', delay: 120, timestamp: at(12 * MIN) })]);

        expect(result).toEqual([expect.objectContaining({ tripId: 'brno', line: 'S91', delay: 120, timestamp: at(12 * MIN) })]);
        expect(result[0]?.city).toBeUndefined();
    });

    it('keeps the neighbour\'s trains that leave at other times or on other lines elsewhere', () => {
        const other = [train('later', { scheduled: at(15 * MIN), timestamp: at(15 * MIN) }), train('praha', { line: 'R18', headsign: 'Praha hl. n.' })];

        expect(merge([train('brno')], other).map(d => d.tripId)).toEqual(['brno', 'praha', 'later']);
    });

    // Two towns' buses `4` may leave one stop at once, each to its own end.
    it('keeps two networks\' buses of one line to different places apart', () => {
        const own = [departure({ tripId: 'brno', type: 'bus', line: '4', headsign: 'Bystřice pod Hostýnem' })];
        const other = [departure({ tripId: 'idzk', type: 'bus', line: '4', headsign: 'Kroměříž, nádraží' })];

        expect(merge(own, other)).toHaveLength(2);
    });

    // Předboj,rozcestí: PID runs 369 on to Štětí, DÚK's copy of the trip ends at its border in Mělník.
    it('pairs a line\'s buses to different places where they leave from one platform', () => {
        const pairs = [[platform('U1Z1', { code: 'A' }), platform('2905-1', { code: '1', city: 'duk' })]] as const;
        const own = [departure({ tripId: 'pid', type: 'bus', line: '369', headsign: 'Štětí,záv.', platform: 'A' })];
        const other = [departure({ tripId: 'duk', type: 'bus', line: '369', headsign: 'Mělník,Mlazice', platform: '1', platformStopId: '2905-1' })];

        expect(merge(own, other, { city: 'duk', platforms: pairs }).map(d => [d.tripId, d.twin?.tripId])).toEqual([['pid', 'duk']]);
        expect(merge(own, other, { city: 'duk' })).toHaveLength(2);
    });

    // Nezabylice,Na seníku: both networks number a platform `1`, but not the same one.
    it('keeps a line\'s buses apart where only the platforms\' codes are equal', () => {
        const pairs = [[platform('U1Z2', { code: '2' }), platform('2905-2', { code: '2', city: 'duk' })]] as const;
        const own = [departure({ tripId: 'pid', type: 'bus', line: '369', headsign: 'Štětí,záv.', platform: '1' })];
        const other = [departure({ tripId: 'duk', type: 'bus', line: '369', headsign: 'Praha,Ládví', platform: '1', platformStopId: '2905-1' })];

        expect(merge(own, other, { city: 'duk', platforms: pairs })).toHaveLength(2);
    });

    // One rail platform may serve both directions, so nothing tells the two apart from trains that cross here.
    it('keeps a fast and a stopping train of one number to different places apart', () => {
        const other = [train('idzk', { line: 'Sp5', headsign: 'St. Město u U.H.' })];

        expect(merge([train('brno', { line: 'S5', headsign: 'Uherský Brod' })], other)).toHaveLength(2);
    });

    it('pairs buses only on their line', () => {
        const own = [departure({ tripId: 'brno', type: 'bus', line: '900', headsign: 'Zlín,aut.st.' })];
        const other = [departure({ tripId: 'idzk', type: 'bus', line: '901', headsign: 'Zlín,aut.st.' })];

        expect(merge(own, other)).toHaveLength(2);
    });

    it('returns the board\'s own list itself when the neighbour has nothing there', () => {
        const own = [train('brno')];
        expect(merge(own, [])).toBe(own);
    });
});

describe('departuresOfNetwork', () => {
    const merged = [departure({ tripId: 'own', networks: ['brno'] }), departure({ tripId: 'theirs', city: 'idzk', networks: ['idzk'] })];

    it('keeps one network\'s departures', () => {
        expect(departuresOfNetwork(merged, 'brno').map(d => d.tripId)).toEqual(['own']);
        expect(departuresOfNetwork(merged, 'idzk').map(d => d.tripId)).toEqual(['theirs']);
    });

    it('keeps all without a network picked', () => {
        expect(departuresOfNetwork(merged, null)).toBe(merged);
    });

    // The filter outlives the neighbour's last departure of the day.
    it('keeps the board\'s own departures once the neighbour lists nothing', () => {
        const board = merge([departure({ tripId: 'own' })], []);
        expect(departuresOfNetwork(board, 'brno')).toBe(board);
    });

    it('keeps a shared line for either of its networks', () => {
        const shared = [departure({ tripId: 'both', networks: ['brno', 'idzk'] })];
        expect(departuresOfNetwork(shared, 'brno')).toBe(shared);
        expect(departuresOfNetwork(shared, 'idzk')).toBe(shared);
    });
});

describe('boardNetworks', () => {
    it('lists the board\'s own network first, then the neighbours whose lines it shows', () => {
        expect(boardNetworks([departure({ city: 'idzk', networks: ['idzk'] }), departure({ networks: ['brno'] })], 'brno')).toEqual(['brno', 'idzk']);
        expect(boardNetworks([departure()], 'brno')).toEqual(['brno']);
    });

    // A board whose every neighbour's trip pairs with its own still belongs to both networks.
    it('names a network whose departures all show on shared rows', () => {
        expect(boardNetworks([departure({ networks: ['brno', 'idzk'] })], 'brno')).toEqual(['brno', 'idzk']);
    });
});

// Kroměříž and Brno could both run a line `4` past one stop.
it('groups two networks\' lines of one name apart', () => {
    const groups = groupDepartures([departure({ line: '4', tripId: 'a' }), departure({ line: '4', tripId: 'b', city: 'idzk' })], 'line');

    expect(groups.map(g => [g.line, g.city])).toEqual([['4', undefined], ['4', 'idzk']]);
});

describe('withSharedPlatforms', () => {
    // Brankovice,křiž.: IDZK codes its platforms 1 and 2; IDS JMK's poles on the same spots carry only a direction.
    const ids1 = platform('U1Z1', { direction: 'Brankovice, železniční stanice' });
    const ids2 = platform('U1Z2', { direction: 'Malínky' });
    const idzk1 = platform('P1', { code: '1', city: 'idzk' });
    const idzk2 = platform('P2', { code: '2', city: 'idzk' });
    const pairs = [[ids1, idzk1], [ids2, idzk2]] as const;

    it('names both networks\' departures by the platform code either network gives the spot', () => {
        const result = withSharedPlatforms([
            departure({ tripId: 'ids', platformStopId: 'U1Z1', platformDirection: 'Brankovice, železniční stanice' }),
            departure({ tripId: 'idzk', city: 'idzk', platformStopId: 'P2', platform: '2' }),
        ], pairs);

        expect(result.map(d => [d.tripId, d.platform, d.platformDirection])).toEqual([['ids', '1', undefined], ['idzk', '2', undefined]]);
    });

    it('puts the neighbour\'s departures under the board\'s own code where both networks code the spot', () => {
        const result = withSharedPlatforms([departure({ city: 'idzk', platformStopId: 'P1', platform: '1' })], [[platform('A', { code: 'B' }), idzk1]]);

        expect(result[0]?.platform).toBe('B');
    });

    it('names a departure from a platform\'s alias like one from the platform', () => {
        const result = withSharedPlatforms([departure({ city: 'idzk', platformStopId: 'P1b', platform: '1' })], [[platform('A', { code: 'B' }), platform('P1', { code: '1', city: 'idzk', aliases: ['P1b'] })]]);

        expect(result[0]?.platform).toBe('B');
    });

    it('names a platform several stand on by its best match, listed first', () => {
        const pid = platform('A', { city: 'prague' });
        const result = withSharedPlatforms([departure({ city: 'prague', platformStopId: 'A' })], [[platform('1-1', { code: '1' }), pid], [platform('1-2', { code: '2' }), pid]]);

        expect(result[0]?.platform).toBe('1');
    });

    it('keeps the platform the board\'s own feed sends', () => {
        const own = [departure({ platformStopId: 'U1Z1', platform: '5' })];
        expect(withSharedPlatforms(own, pairs)).toBe(own);
    });

    it('leaves departures from platforms with no twin as they are', () => {
        const other = [departure({ city: 'idzk', platformStopId: 'P9', platform: '9' })];
        expect(withSharedPlatforms(other, pairs)).toBe(other);
    });
});

describe('withPlatformIds', () => {
    const duk = stopModel([{ id: '2894', platforms: [{ id: '2894-1', code: '1' }, { id: '2894-2', code: '2' }, { id: '2894-3', code: '3' }, { id: '2894-4', code: '3' }] }]);
    const from = (code: string) => withPlatformIds([departure({ platform: code, stopId: '2894:2894-1,2894-2,2894-3,2894-4' })], duk)[0]?.platformStopId;

    it('finds the platform of a departure\'s code at the station it was asked for by', () => {
        expect(from('2')).toBe('2894-2');
    });

    it('leaves a code no platform or several carry', () => {
        expect(from('9')).toBeUndefined();
        expect(from('3')).toBeUndefined();
    });
});

describe('departureToOpen', () => {
    const twin = { city: 'prague', tripId: 'pid', vehicleId: null };

    it('opens the row\'s own trip, whatever its twin', () => {
        expect(departureToOpen(departure({ tripId: 'duk', twin }))).toMatchObject({ tripId: 'duk', twin });
    });

    // DÚK's live board names no trip for some departures that PID's timetable has.
    it('opens the twin\'s trip in its own network where the row names none', () => {
        const opened = departureToOpen(departure({ tripId: undefined, twin }));
        expect(opened).toMatchObject({ tripId: 'pid', city: 'prague' });
        expect(opened?.twin).toBeUndefined();
    });

    it('opens nothing where neither network names a trip', () => {
        expect(departureToOpen(departure({ tripId: undefined }))).toBeNull();
    });
});

describe('a line both networks run', () => {
    const s6 = (tripId: string, headsign: string, min: number, extra: Partial<Departure> = {}) =>
        departure({ tripId, line: 'S6', type: 'train', headsign, scheduled: at(min * MIN), timestamp: at(min * MIN), ...extra });
    // Brno's list ends within the hour, IDZK's runs on: only the first S6 has a counterpart.
    const own = [s6('brno-1614', 'Staré Město', 10, { directionId: '1', platformStopId: 'Z98', platformDirection: 'Modřice', route_color: '#f00' })];
    const other = [
        s6('idzk-1614', 'St. Město', 10, { directionId: '0', platformStopId: 'VLAK', platformDirection: 'Šakvice', route_color: '#0f0' }),
        s6('idzk-1728', 'Kunovice', 84, { directionId: '0', platformStopId: 'VLAK', platformDirection: 'Šakvice', route_color: '#0f0' }),
    ];
    const lines = ['train|S6'];
    const networksOf = (board: Departure[]) => Object.fromEntries(board.map(d => [d.tripId, d.networks]));

    it('keeps the neighbour\'s later trips under the board\'s own line, direction and platform', () => {
        const board = merge(own, other, { lines });
        expect(board[1]).toMatchObject({ tripId: 'idzk-1728', city: 'idzk', networks: ['brno', 'idzk'], directionId: '1', platformDirection: 'Modřice', platformStopId: 'VLAK', route_color: '#f00' });
        expect(groupDepartures(board, 'line').map(g => [g.line, g.city, g.networks, g.subGroups.map(s => s.headsign)])).toEqual([['S6', undefined, ['brno', 'idzk'], ['Staré Město', 'Kunovice']]]);
    });

    // R18 at Praha hl. n.: PID's list ends before its next R18, IDZK's has it.
    it('puts the neighbour\'s trips under it while the board lists none of its own', () => {
        const theirs = [departure({ tripId: 'r18', line: 'R18', type: 'train', route_color: '#145651' }), departure({ tripId: 'ex2', line: 'Ex2', type: 'train' })];
        const board = merge(own, theirs, { lines: ['train|R18'], stopLines: [{ name: 'R18', type: 'train', route_color: '#251E62' }] });
        expect(networksOf(board)).toEqual({ 'brno-1614': ['brno'], r18: ['brno', 'idzk'], ex2: ['idzk'] });
        expect(board.find(d => d.tripId === 'r18')?.route_color).toBe('#251E62');
        expect(departuresOfNetwork(board, 'brno').map(d => d.tripId).sort()).toEqual(['brno-1614', 'r18']);
    });

    // The same R18 from IDZK's board: PID lists none of it.
    it('names both networks while the neighbour lists none of its trips, or nothing at all', () => {
        const bus = departure({ tripId: 'bus', line: '4', type: 'bus' });
        expect(networksOf(merge(own, [bus], { lines }))).toEqual({ 'brno-1614': ['brno', 'idzk'], bus: ['idzk'] });
        expect(networksOf(merge(own, [], { lines }))).toEqual({ 'brno-1614': ['brno', 'idzk'] });
    });

    // Uherské Hradiště: Brno's S5 is IDZK's S5 and Sp5.
    it('shows the neighbour\'s trips under the board\'s name for the line', () => {
        const place: NeighbourPlace = { city: 'idzk', platforms: [], lines: new Map([['train|SP5', 'S5']]), ownLines: new Map([['train|S5', 'Sp5']]) };
        const board = withNetworkDepartures([train('brno', { line: 'S5' })], [train('idzk', { line: 'Sp5', scheduled: at(40 * MIN), timestamp: at(40 * MIN) })], 'brno', place);
        expect(board.map(d => [d.tripId, d.line, d.networks])).toEqual([['brno', 'S5', ['brno', 'idzk']], ['idzk', 'S5', ['brno', 'idzk']]]);
    });

    // DÚK's boards call the timetable's S57 `U57`; PID and the shared lines know it as S57.
    it('tells a line by its timetable name where the live board calls it otherwise', () => {
        const u57 = train('duk', { line: 'U57', timetableLine: 'S57', headsign: 'Žatec' });
        const pid = [train('pid', { line: 'S57', headsign: 'Rakovník' }), train('pid-later', { line: 'S57', scheduled: at(40 * MIN), timestamp: at(40 * MIN) })];
        const shown = (board: Departure[]) => board.map(d => [d.tripId, d.line, d.networks]);
        const both = ['brno', 'idzk'];

        expect(shown(merge([u57], pid, { lines: ['train|S57'] }))).toEqual([['duk', 'U57', both], ['pid-later', 'U57', both]]);
        expect(shown(merge([pid[1]], [u57], { lines: ['train|S57'] }))).toEqual([['duk', 'S57', both], ['pid-later', 'S57', both]]);
    });

    it('leaves a line of the same name apart where the networks do not share it', () => {
        const board = merge(own, [other[1]]);
        expect(networksOf(board)).toEqual({ 'brno-1614': ['brno'], 'idzk-1728': ['idzk'] });
        expect(groupDepartures(board, 'line')).toHaveLength(2);
    });

    it('keeps the neighbour\'s own direction where the shared trips disagree on it', () => {
        const both = [...own, s6('brno-1628', 'Tišnov', 24, { directionId: '0', platformStopId: 'Z99', platformDirection: 'Tišnov' })];
        const theirs = [other[0], s6('idzk-1628', 'Tišnov', 24, { directionId: '0', platformStopId: 'VLAK' }), other[1]];
        expect(merge(both, theirs, { lines }).at(-1)).toMatchObject({ networks: ['brno', 'idzk'], directionId: '0', platformDirection: 'Šakvice' });
    });

    it('marks a paired departure even where the neighbour names no trip', () => {
        const [merged] = merge([departure({ tripId: 'pid', line: '369' })], [departure({ tripId: undefined, line: '369' })]);
        expect(merged).toMatchObject({ tripId: 'pid', networks: ['brno', 'idzk'] });
        expect(merged.twin).toBeUndefined();
    });
});
