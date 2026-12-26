import { describe, expect, it } from 'vitest';
import { stopModel } from '@/test/factories';
import { buildPlaces } from './places';
import { favoriteStopsIn, historyWithStops, lineColorAt, mapStopsOf, mapStopsWithOverlay, pinnedStops, pinsOf, pinStopOf, searchableStops } from './collections';

const pin = (stopId: string, city = 'brno') => ({ city, stopId });

const model = stopModel([
    { id: 'S1', platforms: [{ id: 'U1Z1', aliases: ['U1Z1P'], routes: ['T9'] }, { id: 'U1Z2', routes: ['MA'] }] },
    { id: 'S2', platforms: [{ id: 'U2Z1', routes: ['B67'] }] },
    { id: 'S3', platforms: [{ id: 'U3Z1', alightOnly: true }] },
], [{ id: 'E1', station: 'S1', name: 'Vstup', pos: [14.42, 50.08] }]);

describe('pinnedStops', () => {
    // A pin can name an alias or a pre-stops.json PID id; unpinning and reordering must write that id back.
    it('keeps each pin\'s own id next to the stop it opens', () => {
        expect(pinnedStops(model, [pin('S2'), pin('U1Z1P'), pin('gone')]).map(p => [p.pin.stopId, p.pins.length, p.stop.id])).toEqual([
            ['S2', 1, 'S2'],
            ['U1Z1P', 1, 'U1Z1'],
        ]);
    });

    // Unpinning the one card must remove every id it was pinned under, or the card stays.
    it('lists a stop pinned under two of its ids once, at its first pin, with both ids', () => {
        expect(pinnedStops(model, [pin('U1Z1P'), pin('U1Z1')]).map(p => [p.pin.stopId, p.pins.map(x => x.stopId)])).toEqual([['U1Z1P', ['U1Z1P', 'U1Z1']]]);
    });

    it('finds the pins that open a stop, whichever id they were made under', () => {
        expect(pinsOf(model, [pin('U1Z1P'), pin('S2'), pin('U1Z1,U1Z1P')], 'U1Z1').map(p => p.stopId)).toEqual(['U1Z1P', 'U1Z1,U1Z1P']);
        expect(pinsOf(null, [pin('U1Z1')], 'U1Z1')).toHaveLength(1);
    });
});

describe('favoriteStopsIn', () => {
    // Stop ids repeat across networks (Prešov's are plain numbers), so a pin counts only in its own city.
    it('keeps a city\'s own pins, never another city\'s with the same id', () => {
        expect(favoriteStopsIn([pin('S2'), pin('S2', 'presov')], 'brno')).toEqual([pin('S2')]);
    });
});

describe('lineColorAt', () => {
    // One line number can name different routes across a region's towns; the stop's own list is the one that serves it.
    it('takes the colour the stop records for the line', () => {
        expect(lineColorAt(model.byId.get('U2Z1'), '67')).toBe('#007DA8');
        expect(lineColorAt(model.byId.get('U2Z1'), '5')).toBeUndefined();
    });

    it('prefers a live departure colour over the stop list', () => {
        expect(lineColorAt(model.byId.get('U2Z1'), '67', { route_color: '#FF0000' })).toBe('#FF0000');
        expect(lineColorAt(model.byId.get('U2Z1'), '67', { route_color: null })).toBe('#007DA8');
    });
});

describe('mapStopsOf', () => {
    // An alight-only stop has no departures to open.
    it('draws stations, platforms and entrances, leaving out alight-only stops', () => {
        const { stations, platforms } = mapStopsOf(model, []);
        expect(stations.map(s => s.id)).toEqual(['S1', 'S2']);
        expect(platforms.map(p => p.id)).toEqual(['U1Z1', 'U1Z2', 'U2Z1', 'E1']);
    });

    it('keeps only stops of the filtered modes', () => {
        const { stations, platforms } = mapStopsOf(model, ['metro']);
        expect(stations.map(s => s.id)).toEqual(['S1']);
        expect(platforms.map(p => p.id)).toEqual(['U1Z2']);
    });

    it('filters by any mode, keeping stops that serve at least one of those picked', () => {
        expect(mapStopsOf(model, ['bus']).platforms.map(p => p.id)).toEqual(['U2Z1']);
        expect(mapStopsOf(model, ['tram', 'bus']).stations.map(s => s.id)).toEqual(['S1', 'S2']);
        expect(mapStopsOf(model, ['ferry']).stations).toEqual([]);
    });
});

describe('historyWithStops', () => {
    const history = [
        { type: 'stop' as const, city_slug: 'brno', stop_id: 'U1Z1P', stop_name: 'Old name', timestamp: 1 },
        { type: 'stop' as const, city_slug: 'prague', stop_id: 'U1Z1', stop_name: 'Elsewhere', timestamp: 2 },
        { type: 'line' as const, lines: ['9'], timestamp: 3 },
    ];

    // A recent stop shows today's name, platform and lines, however long ago it was searched.
    it('reads the selected city\'s stops from today\'s stop list and keeps the others as stored', () => {
        const shown = historyWithStops(history, model, 'brno');
        expect(shown[0]).toMatchObject({ stop_name: 'Old name', stop: { id: 'U1Z1', name: 'S1' } });
        expect(shown[1]).toBe(history[1]);
        expect(shown[2]).toBe(history[2]);
    });

    it('returns the history itself when no stop resolves', () => {
        expect(historyWithStops(history, null, 'brno')).toBe(history);
    });
});

describe('mapStopsWithOverlay', () => {
    // Nesovice: Brno (IDS JMK) and IDZK name one place apart and their platforms lie metres from each other.
    const brno = stopModel([
        { id: 'U16557', name: 'Nesovice, čerpací stanice', pos: [17.08019, 49.14958], platforms: [{ id: 'U16557Z1', pos: [17.08022, 49.14951], routes: ['B67'] }] },
        { id: 'U16509', name: 'Nesovice, železniční stanice', pos: [17.07952, 49.14914], platforms: [{ id: 'U16509Z3', pos: [17.07943, 49.1491], routes: ['B67'] }] },
    ]);
    const idzk = stopModel([
        { id: 'ST23024', name: 'Nesovice,čerp.st.', pos: [17.0802, 49.14958], platforms: [{ id: '1133932', pos: [17.08016, 49.14952], routes: ['B67'] }] },
        { id: 'ST99', name: 'Nesovice, železniční stanice', pos: [17.0796, 49.1492], platforms: [{ id: 'P99', pos: [17.0790, 49.1496], routes: ['B67'] }] },
        { id: 'ST100', name: 'Nesovice, Kotáry', pos: [17.09239, 49.14914], platforms: [{ id: 'P100', pos: [17.09251, 49.14912], routes: ['B67'] }] },
    ]);
    const inIdzk = { ...idzk, city: 'idzk' };
    const inBrno = { ...brno, city: 'brno' };
    const places = buildPlaces({ version: 1, links: [{
        networks: ['brno', 'idzk'],
        stations: [['U16557', 'ST23024'], ['U16509', 'ST99']],
        platforms: [['U16557Z1', '1133932']],
    }] });
    const ids = (stops: readonly { id: string }[]) => stops.map(s => s.id);

    it('leaves out a neighbour\'s station and platforms at the place of ours, whatever their names', () => {
        const shown = mapStopsWithOverlay('brno', brno, [inIdzk], places, []);
        expect(ids(shown.stations)).toEqual(['U16557', 'U16509', 'ST100']);
        expect(ids(shown.platforms)).toEqual(['U16557Z1', 'U16509Z3', 'P99', 'P100']);
    });

    it('searches the neighbour\'s stops but those standing where ours do', () => {
        expect(ids(searchableStops('brno', brno, [inIdzk], places))).toEqual(['U16557', 'U16509', 'U16557Z1', 'U16509Z3', 'ST100', 'P99', 'P100']);
    });

    it('searches the selected network\'s own stops alone without a neighbour in view', () => {
        expect(ids(searchableStops('brno', brno, [], places))).toEqual(['U16557', 'U16509', 'U16557Z1', 'U16509Z3']);
    });

    it('keeps a neighbour\'s stop whose place of ours is not drawn', () => {
        const withoutOwn = stopModel([]);
        expect(ids(mapStopsWithOverlay('brno', withoutOwn, [inIdzk], places, []).stations)).toEqual(['ST23024', 'ST99', 'ST100']);
    });

    it('draws a place two neighbours share once', () => {
        const shown = mapStopsWithOverlay('prague', stopModel([]), [inBrno, inIdzk], places, []);
        expect(ids(shown.stations)).toEqual(['U16557', 'U16509', 'ST100']);
    });

    it('keeps the selected network\'s own stops whole', () => {
        const shown = mapStopsWithOverlay('idzk', idzk, [inBrno], places, []);
        expect(ids(shown.stations)).toEqual(['ST23024', 'ST99', 'ST100']);
        expect(ids(shown.platforms)).toEqual(['1133932', 'P99', 'P100', 'U16509Z3']);
    });
});

describe('pinStopOf', () => {
    const opened = { tripId: 't', line: '9', headsign: 'Centrum', stopId: 'U1Z1P', boardId: null };
    const linePin = (stopId: string, headsign = 'Centrum') => ({ city: 'brno', stopId, line: '9', headsign });

    it('pins at the board the trip was opened from, else at the departure\'s station', () => {
        expect(pinStopOf(model, [], 'brno', { ...opened, boardId: 'U1Z1P' })).toBe('U1Z1');
        expect(pinStopOf(model, [], 'brno', opened)).toBe('S1');
    });

    // Another id for the same pin would list the line twice.
    it('keeps the id of a pin the line already has there', () => {
        expect(pinStopOf(model, [linePin('U1Z1P')], 'brno', opened)).toBe('U1Z1P');
        expect(pinStopOf(model, [linePin('U1Z1P', 'Depo'), linePin('S2')], 'brno', opened)).toBe('S1');
    });
});
