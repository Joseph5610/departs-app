import { describe, expect, it } from 'vitest';
import { MIN, at, departure } from '@/test/factories';
import type { Platform } from '@/types';
import { boardNetworks, departuresOfNetwork, withNetworkDepartures } from './networks';
import { withSharedPlatforms } from './platforms';
import { groupDepartures } from './grouping';

const platform = (id: string, overrides: Partial<Platform> = {}): Platform =>
    ({ kind: 'platform', id, station: 'S', name: 'Brankovice,křiž.', pos: [17.13, 49.15], lines: [], ...overrides });

const train = (tripId: string, overrides: Parameters<typeof departure>[0] = {}) =>
    departure({ tripId, type: 'train', line: 'S91', headsign: 'Brno,hl.n.', scheduled: at(10 * MIN), timestamp: at(10 * MIN), ...overrides });

describe('withNetworkDepartures', () => {
    it('adds the neighbour\'s departures in time order, each tagged with its network', () => {
        const own = [departure({ tripId: 'own', timestamp: at(8 * MIN) })];
        const result = withNetworkDepartures(own, [departure({ tripId: 'bus', line: '900', type: 'bus', timestamp: at(3 * MIN) })], 'idzk');

        expect(result.map(d => [d.tripId, d.city])).toEqual([['bus', 'idzk'], ['own', undefined]]);
    });

    // Trains across the border are in both feeds, each network spelling headsign and line its own way (Uherské Hradiště).
    it('shows a trip both networks list once, as the board\'s own', () => {
        const own = [train('brno', { line: 'S5', headsign: 'Staré Město u Uherského Hradiště' })];
        const other = [train('idzk', { line: 'S5', headsign: 'St. Město u U.H.', scheduled: at(10 * MIN + 30_000) })];

        expect(withNetworkDepartures(own, other, 'idzk').map(d => d.tripId)).toEqual(['brno']);
    });

    // 16:46 at Uherské Hradiště: IDZK's Sp5 is Brno's S5 to Staré Město; IDZK's S5 to Bojkovice is Brno's to Uherský Brod.
    it('pairs two trains leaving at once by their shared destination before their line', () => {
        const own = [train('brno-mesto', { line: 'S5', headsign: 'Staré Město u Uherského Hradiště' }), train('brno-brod', { line: 'S5', headsign: 'Uherský Brod' })];
        const other = [train('idzk-bojkovice', { line: 'S5', headsign: 'Bojkovice' }), train('idzk-mesto', { line: 'Sp5', headsign: 'St. Město u U.H.' })];

        expect(withNetworkDepartures(own, other, 'idzk').map(d => [d.tripId, d.twin?.tripId])).toEqual([['brno-mesto', 'idzk-mesto'], ['brno-brod', 'idzk-bojkovice']]);
    });

    // The trip's panel offers the same train in the other network (Mělník: PID and DÚK both list R23).
    it('links a trip both networks list to the neighbour\'s copy', () => {
        const result = withNetworkDepartures([train('pid')], [train('duk', { vehicleId: 'v1' })], 'duk');
        expect(result.map(d => d.twin)).toEqual([{ city: 'duk', tripId: 'duk', vehicleId: 'v1' }]);
    });

    it('takes the neighbour\'s live delay where only its copy carries one, keeping the board\'s own row', () => {
        const result = withNetworkDepartures([train('brno', { delay: null })], [train('idzk', { line: 'Sp5', delay: 120, timestamp: at(12 * MIN) })], 'idzk');

        expect(result).toEqual([expect.objectContaining({ tripId: 'brno', line: 'S91', delay: 120, timestamp: at(12 * MIN) })]);
        expect(result[0]?.city).toBeUndefined();
    });

    it('keeps the neighbour\'s trains that leave at other times or on other lines elsewhere', () => {
        const other = [train('later', { scheduled: at(15 * MIN), timestamp: at(15 * MIN) }), train('praha', { line: 'R18', headsign: 'Praha hl. n.' })];

        expect(withNetworkDepartures([train('brno')], other, 'idzk').map(d => d.tripId)).toEqual(['brno', 'praha', 'later']);
    });

    // Two towns' buses `4` may leave one stop at once, each to its own end.
    it('keeps two networks\' buses of one line to different places apart', () => {
        const own = [departure({ tripId: 'brno', type: 'bus', line: '4', headsign: 'Bystřice pod Hostýnem' })];
        const other = [departure({ tripId: 'idzk', type: 'bus', line: '4', headsign: 'Kroměříž, nádraží' })];

        expect(withNetworkDepartures(own, other, 'idzk')).toHaveLength(2);
    });

    it('pairs buses only on their line', () => {
        const own = [departure({ tripId: 'brno', type: 'bus', line: '900', headsign: 'Zlín,aut.st.' })];
        const other = [departure({ tripId: 'idzk', type: 'bus', line: '901', headsign: 'Zlín,aut.st.' })];

        expect(withNetworkDepartures(own, other, 'idzk')).toHaveLength(2);
    });

    it('returns the board\'s own list itself when the neighbour has nothing there', () => {
        const own = [train('brno')];
        expect(withNetworkDepartures(own, [], 'idzk')).toBe(own);
    });
});

describe('departuresOfNetwork', () => {
    const merged = [departure({ tripId: 'own' }), departure({ tripId: 'theirs', city: 'idzk' })];

    it('keeps one network\'s departures, the board\'s own by its city', () => {
        expect(departuresOfNetwork(merged, 'brno', 'brno').map(d => d.tripId)).toEqual(['own']);
        expect(departuresOfNetwork(merged, 'idzk', 'brno').map(d => d.tripId)).toEqual(['theirs']);
    });

    it('keeps all without a network picked', () => {
        expect(departuresOfNetwork(merged, null, 'brno')).toBe(merged);
    });
});

describe('boardNetworks', () => {
    it('lists the board\'s own network first, then the neighbours it shows', () => {
        expect(boardNetworks([departure({ city: 'idzk' }), departure()], 'brno')).toEqual(['brno', 'idzk']);
        expect(boardNetworks([departure()], 'brno')).toEqual(['brno']);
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

    it('keeps the platform the board\'s own feed sends', () => {
        const own = [departure({ platformStopId: 'U1Z1', platform: '5' })];
        expect(withSharedPlatforms(own, pairs)).toBe(own);
    });

    it('leaves departures from platforms with no twin as they are', () => {
        const other = [departure({ city: 'idzk', platformStopId: 'P9', platform: '9' })];
        expect(withSharedPlatforms(other, pairs)).toBe(other);
    });
});
