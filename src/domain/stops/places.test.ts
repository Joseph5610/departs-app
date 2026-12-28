import { describe, expect, it } from 'vitest';
import { stopModel } from '@/test/factories';
import { resolveStop } from './model';
import { buildPlaces, coveredBy, NO_PLACES, sharingCity, stopSharedWith, stopTwin } from './places';

describe('a stop\'s place in another network', () => {
    // Zlonice: PID keeps the bus stop and the railway station apart, DÚK has one station of both.
    const pid = stopModel([
        { id: 'bus', name: 'Zlonice', platforms: [{ id: 'bus1', code: 'A' }, { id: 'bus2', code: 'B' }] },
        { id: 'rail', name: 'Zlonice', platforms: [{ id: 'rail1' }] },
    ]);
    const duk = stopModel([{ id: '2310', name: 'Zlonice', platforms: [{ id: '2310-1', code: '1' }, { id: '2310-2', code: '2' }, { id: '2310-92' }] }]);
    const places = buildPlaces({ version: 1, links: [{
        networks: ['prague', 'duk'],
        stations: [['bus', '2310'], ['rail', '2310']],
        platforms: [['bus1', '2310-1'], ['rail1', '2310-92']],
    }] });

    it('takes a station\'s place whole, with the platforms standing on one spot', () => {
        const twin = stopTwin(resolveStop(pid, 'bus')!, 'prague', 'duk', duk, places);

        expect(twin).toMatchObject({ city: 'duk', departuresIds: ['2310:2310-1,2310-2,2310-92'] });
        expect(twin?.platforms.map(([own, other]) => [own.id, other.id, other.city])).toEqual([['bus1', '2310-1', 'duk']]);
    });

    it('asks for each of several stations at the place', () => {
        expect(stopTwin(resolveStop(duk, '2310')!, 'duk', 'prague', pid, places)?.departuresIds).toEqual(['bus:bus1,bus2', 'rail:rail1']);
    });

    it('takes only the platform on a platform\'s own spot', () => {
        expect(stopTwin(resolveStop(pid, 'rail1')!, 'prague', 'duk', duk, places)?.departuresIds).toEqual(['2310:2310-92']);
        expect(stopTwin(resolveStop(pid, 'bus2')!, 'prague', 'duk', duk, places)).toBeNull();
    });

    it('names the network sharing the board, of those the rider may see', () => {
        const station = resolveStop(pid, 'bus')!;

        expect(sharingCity(station, 'prague', ['prague', 'idzk', 'duk'], places)).toBe('duk');
        expect(sharingCity(station, 'prague', ['prague', 'idzk'], places)).toBeNull();
        expect(sharingCity(station, 'prague', ['duk'], NO_PLACES)).toBeNull();
        expect(sharingCity(resolveStop(pid, 'bus2')!, 'prague', ['duk'], places)).toBeNull();
    });

    it('names a stop as another network does: by its platform there, else its station', () => {
        expect(stopSharedWith('prague', 'duk', duk.byId.get('2310-1'), places)).toBe('bus1');
        expect(stopSharedWith('prague', 'duk', duk.byId.get('2310-2'), places)).toBe('bus');
        expect(stopSharedWith('duk', 'prague', pid.byId.get('bus'), places)).toBe('2310');
        expect(stopSharedWith('idzk', 'prague', pid.byId.get('bus1'), places)).toBeNull();
        expect(stopSharedWith('prague', 'duk', undefined, places)).toBeNull();
    });

    it('finds none where the network\'s stops lack the linked one', () => {
        expect(stopTwin(resolveStop(pid, 'bus')!, 'prague', 'duk', stopModel([]), places)).toBeNull();
    });
});

describe('where a network has only what another has too', () => {
    const link = { networks: ['prague', 'duk'] as [string, string], stations: [['P', 'D']] as Array<[string, string]>, platforms: [['P1', 'D1']] as Array<[string, string]> };
    const places = buildPlaces({ version: 1, links: [{ ...link, covered: [{ stations: { '1|1': 4 }, platforms: {} }, { stations: { '2|2': 5, '3|3': 6 }, platforms: { '2|2': 5 } }] }] });
    const pid = stopModel([{ id: 'P', platforms: [{ id: 'P1' }] }]);

    it('is told for each side of the pair, apart for stations and platforms, also before the stops load', () => {
        expect(coveredBy('prague', 'duk', 'stations', places, pid)).toEqual(new Map([['2|2', 5], ['3|3', 6]]));
        expect(coveredBy('prague', 'duk', 'platforms', places, null)).toEqual(new Map([['2|2', 5]]));
        expect(coveredBy('duk', 'prague', 'stations', places, stopModel([{ id: 'D', platforms: [{ id: 'D1' }] }]))).toEqual(new Map([['1|1', 4]]));
    });

    it('is not trusted once the other\'s stops lack a shared one, or nobody boards there', () => {
        const renumbered = stopModel([{ id: 'P', platforms: [{ id: 'P2' }] }]);
        const closed = stopModel([{ id: 'P', platforms: [{ id: 'P1', alightOnly: true }] }]);

        expect(coveredBy('prague', 'duk', 'stations', places, stopModel([]))).toBeUndefined();
        expect(coveredBy('prague', 'duk', 'stations', places, renumbered)).toBeDefined();
        expect(coveredBy('prague', 'duk', 'platforms', places, renumbered)).toBeUndefined();
        expect(coveredBy('prague', 'duk', 'platforms', places, closed)).toBeUndefined();
    });

    it('is unknown from a file published without it', () => {
        expect(coveredBy('prague', 'duk', 'stations', buildPlaces({ version: 1, links: [link] }), pid)).toBeUndefined();
    });
});

describe('the lines two networks share', () => {
    const model = stopModel([{ id: 'S', platforms: [{ id: 'S1' }] }]);
    const places = buildPlaces({ version: 1, links: [{ networks: ['brno', 'idzk'], stations: [['S', 'S']], platforms: [], lines: [['train', 'S5', 'Sp5'], ['train', 'S5', 'S5']] }] });
    const twinOf = (own: string, city: string, at = places) => stopTwin(resolveStop(model, 'S')!, own, city, model, at);

    it('are named as the board\'s network names them, from either side', () => {
        expect(Object.fromEntries(twinOf('brno', 'idzk')!.lines)).toEqual({ 'train|S5': 'S5', 'train|SP5': 'S5' });
        expect(Object.fromEntries(twinOf('idzk', 'brno')!.lines)).toEqual({ 'train|S5': 'S5' });
        expect([...twinOf('idzk', 'brno')!.ownLines.keys()].sort()).toEqual(['train|S5', 'train|SP5']);
    });

    it('are none in a file from before they were published', () => {
        const old = buildPlaces({ version: 1, links: [{ networks: ['brno', 'idzk'], stations: [['S', 'S']], platforms: [] }] });
        expect(twinOf('brno', 'idzk', old)!.lines.size).toBe(0);
    });
});
