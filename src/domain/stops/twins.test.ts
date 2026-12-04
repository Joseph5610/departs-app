import { describe, expect, it } from 'vitest';
import { stopModel, stopTime } from '@/test/factories';
import { boardableStopId, indexStops, platformTwins, stopTwin } from './twins';

const AT: [number, number] = [14.42, 50.08];
const NEAR: [number, number] = [14.4205, 50.0801];

const model = stopModel([
    { id: 'S', name: 'Sídliště', pos: AT, platforms: [{ id: 'S-arr', alightOnly: true }, { id: 'S-dep', routes: ['B67'] }] },
    { id: 'T', name: 'Smyčka', pos: AT, platforms: [{ id: 'T-arr', alightOnly: true }] },
    { id: 'U', name: 'Smyčka', pos: NEAR, platforms: [{ id: 'U-dep', routes: ['T9'] }] },
]);
const grids = [indexStops(model.stations.filter(s => !s.alightOnly), 250), indexStops(model.platforms.filter(p => !p.alightOnly), 250)] as const;
const open = (stopId: string, name: string, coordinates: [number, number] = AT) =>
    boardableStopId({ ...stopTime(1, '12:00:00', { stop_id: stopId, stop_name: name }), geometry: { type: 'Point', coordinates } }, model, ...grids);

describe('boardableStopId', () => {
    it('opens a timeline stop that has departures itself', () => {
        expect(open('S-dep', 'Sídliště')).toBe('S-dep');
    });

    // A terminus platform is kept for alighting only; its station's board has the onward departures.
    it('opens the station of an arrival-only platform, whatever name the trip gives it', () => {
        expect(open('S-arr', 'Sídliště, konečná')).toBe('S');
    });

    // A platform alias may equal its station's id; the station is still the board an arrival-only platform opens.
    it('finds the station even where a platform alias shares its id', () => {
        const shadowed = stopModel([{ id: 'S', name: 'Sídliště', platforms: [{ id: 'S-arr', alightOnly: true }, { id: 'S-dep', aliases: ['S'], routes: ['B67'] }] }]);
        const stopAt = { ...stopTime(1, '12:00:00', { stop_id: 'S-arr', stop_name: 'Jinak' }), geometry: { type: 'Point' as const, coordinates: AT } };
        expect(boardableStopId(stopAt, shadowed, ...grids)).toBe('S');
    });

    it('falls back to a nearby same-named stop where the whole station is arrival-only, or the list lacks the stop', () => {
        expect(open('T-arr', 'Smyčka')).toBe('U');
        expect(open('X1', 'Smyčka', NEAR)).toBe('U');
    });
});

describe('stopTwin', () => {
    // Nesovice: IDZK's train platform lies 7 m from Brno's, under a station each network names apart.
    const brno = stopModel([{ id: 'U16509', name: 'Nesovice, železniční stanice', pos: [17.07952, 49.14914], platforms: [
        { id: 'U16509Z3', pos: [17.07943, 49.1491], routes: ['B67'] },
        { id: 'U16509Z10', pos: [17.08019, 49.14932], routes: ['B67'] },
    ] }]);
    const idzk = stopModel([{ id: 'STCZ35265', name: 'Nesovice', pos: [17.08021, 49.14926], platforms: [{ id: 'VLAK-CZ35265', routes: ['B67'] }] }]);
    const grids = [indexStops(idzk.platforms, 15), indexStops(idzk.stations, 250)] as const;
    const board = (stop: { id: string; name: string; pos: [number, number]; lines: [] }, platforms: typeof brno.platforms, kind: 'station' | 'platform') =>
        ({ kind, id: stop.id, name: stop.name, pos: stop.pos, lines: [], platforms });

    it('opens the station of a platform shared with one of the station\'s own, whatever it is called', () => {
        expect(stopTwin(board({ ...brno.stations[0]!, lines: [] }, brno.platforms, 'station'), ...grids)?.id).toBe('STCZ35265');
    });

    it('opens the platform on a platform', () => {
        expect(stopTwin(board({ ...brno.platforms[1]!, lines: [] }, [brno.platforms[1]!], 'platform'), ...grids)?.id).toBe('VLAK-CZ35265');
    });

    it('finds none where no platform is shared and the names differ', () => {
        expect(stopTwin(board({ ...brno.platforms[0]!, lines: [] }, [brno.platforms[0]!], 'platform'), ...grids)).toBeUndefined();
    });
});

describe('platformTwins', () => {
    it('pairs each platform with the other network\'s on the same spot, leaving out one with none', () => {
        const brno = stopModel([{ id: 'U16509', name: 'Nesovice, železniční stanice', pos: [17.07952, 49.14914], platforms: [
            { id: 'U16509Z3', pos: [17.07943, 49.1491], routes: ['B67'] },
            { id: 'U16509Z10', pos: [17.08019, 49.14932], routes: ['B67'] },
        ] }]);
        const idzk = stopModel([{ id: 'STCZ35265', name: 'Nesovice', pos: [17.08021, 49.14926], platforms: [{ id: 'VLAK-CZ35265', routes: ['B67'] }] }]);

        expect(platformTwins(brno.platforms, indexStops(idzk.platforms, 15)).map(([own, other]) => [own.id, other.id])).toEqual([['U16509Z10', 'VLAK-CZ35265']]);
    });
});
