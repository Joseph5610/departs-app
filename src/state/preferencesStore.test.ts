import { afterEach, describe, expect, it, vi } from 'vitest';
import { mergePersisted, usePreferencesStore } from './preferencesStore';
import { SIDEBAR } from '@/config/ui';

const defaults = usePreferencesStore.getState();
const stop = (stop_id: string, timestamp: number) => ({ type: 'stop', timestamp, stop_id, stop_name: stop_id, coordinates: [14.4, 50.1] });

// A stored value from an older app version or a corrupted write must fall back, never crash the app on start.
describe('mergePersisted', () => {
    it('keeps valid history entries, drops corrupt ones and repeats of the same search', () => {
        const merged = mergePersisted({
            searchHistory: [stop('U1', 2), { type: 'stop', stop_id: 'broken' }, stop('U1', 1), { type: 'line', timestamp: 3, lines: ['22'] }, 'junk'],
        }, defaults);

        expect(merged.searchHistory.map((item) => (item.type === 'stop' ? item.stop_id : item.type))).toEqual(['U1', 'line']);
    });

    it('drops malformed favourite lines and keeps well-formed ones', () => {
        const merged = mergePersisted({
            favoriteLines: [{ city: 'prague', stopId: 'U1', line: '22', headsign: 'Bílá Hora' }, { city: 'prague', line: 22 }],
        }, defaults);

        expect(merged.favoriteLines).toEqual([{ city: 'prague', stopId: 'U1', line: '22', headsign: 'Bílá Hora' }]);
    });

    it('keeps pins with their city and drops corrupt ones', () => {
        const merged = mergePersisted({ favoriteStops: ['U1', { city: 'brno', stopId: 'U2', extra: 1 }, { stopId: 'U3' }, 3] }, defaults);

        expect(merged.favoriteStops).toEqual([{ city: 'brno', stopId: 'U2' }]);
    });

    it('falls back for values of the wrong type or outside the allowed options', () => {
        const merged = mergePersisted({ refreshIntervalS: 7, showStops: 'yes', favoriteStops: [1, 2], departureSort: 'line' }, defaults);

        expect(merged).toMatchObject({ refreshIntervalS: defaults.refreshIntervalS, showStops: defaults.showStops, favoriteStops: defaults.favoriteStops, departureSort: 'line' });
    });

    it('keeps the stored home layout, completed with sections it lacks', () => {
        const merged = mergePersisted({ homeSections: [{ id: 'network', isHidden: true }, { id: 'weather', isHidden: false }, 'junk'] }, defaults);

        expect(merged.homeSections.map(section => [section.id, section.isHidden])).toEqual([
            ['network', true], ['disruptions', false], ['favorites', false], ['nearby', false],
        ]);
    });

    it('holds a stored panel width within its limits and resets an unusable one to the default', () => {
        expect(mergePersisted({ sidebarWidthPx: 40 }, defaults).sidebarWidthPx).toBe(SIDEBAR.MIN_WIDTH_PX);
        expect(mergePersisted({ sidebarWidthPx: 5000 }, defaults).sidebarWidthPx).toBe(SIDEBAR.MAX_WIDTH_PX);
        expect(mergePersisted({ sidebarWidthPx: 612.4 }, defaults).sidebarWidthPx).toBe(612);
        expect(mergePersisted({ sidebarWidthPx: -3 }, defaults).sidebarWidthPx).toBe(0);
        expect(mergePersisted({ sidebarWidthPx: '700' }, defaults).sidebarWidthPx).toBe(0);
    });

    it('falls back from a stored region the app no longer has', () => {
        expect(mergePersisted({ selectedCity: 'atlantis' }, defaults).selectedCity).toBe(defaults.selectedCity);
        expect(mergePersisted({ selectedCity: 'brno' }, defaults).selectedCity).toBe('brno');
    });

    it('ignores a stored value that is not an object at all', () => {
        expect(mergePersisted('corrupt', defaults)).toBe(defaults);
    });
});

describe('the region at launch', () => {
    afterEach(() => vi.unstubAllGlobals());

    const regionAt = (pathname: string, state: unknown) => {
        vi.stubGlobal('window', { location: { pathname, search: '' }, history: { state } });
        return mergePersisted({ selectedCity: 'prague' }, defaults).selectedCity;
    };

    it('is the one a link from outside names', () => {
        expect(regionAt('/brno/stop/U1', null)).toBe('brno');
        expect(regionAt('/brno', null)).toBe('brno');
    });

    // The stored region may be older than the one a link opened, or another tab's.
    it('is kept by a reloaded stop or trip, whose network may be another', () => {
        expect(regionAt('/idzk/trip/T1', { depth: 1, from: '/brno/stop/U1', region: 'brno' })).toBe('brno');
    });

    it('is the URL\'s on any other page, whatever the entry says', () => {
        expect(regionAt('/brno/stats', { depth: 1, from: null, region: 'idzk' })).toBe('brno');
    });

    it('is the URL\'s where the entry names no known region', () => {
        expect(regionAt('/brno/trip/T1', { depth: 1, from: null, region: 'atlantis' })).toBe('brno');
    });
});
