import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import type { SearchHistoryItem, SearchHistoryBase, FavoriteLine, FavoriteStop, HomeSectionSetting } from '@/types';
import { homeLayout } from '@/domain/home';
import { getDefaultCitySlug } from '@/domain/cities';
import { entryRegion } from '@/lib/history';
import { detailCityOf, matchRoutePath } from '@/lib/routes';
import { FRONTEND_CITIES_CONFIG } from '@/config/cities';
import { HOME_SECTION_ORDER, PREFERENCES_LIMITS } from '@/config/ui';
import { REFRESH_INTERVAL_OPTIONS_S, TRANSIT_REFRESH_S, type RefreshIntervalS } from '@/config/data';
import '@/lib/zodConfig';
import { z } from 'zod/mini';
import { searchHistoryKey } from '@/lib/searchHistory';
import { firstUnique } from '@/lib/search';
import { isSameFavoriteLine, reorderShown, restoreAt } from '@/domain/departures';
import { isSameFavoriteStop } from '@/domain/stops';
import type { DisruptionPushSync } from '@/domain/alerts';
import { storedSidebarWidth } from '@/lib/sidebar';


interface PreferencesState {
    showVehicles: boolean;
    showStops: boolean;
    showStopLabels: boolean;
    showPointsOfSale: boolean;
    /** Disruptions placed on the map, in cities whose alerts carry a location. */
    showAlertsOnMap: boolean;
    /** The city's backbone network (metro, tram or trolleybus lines) drawn on the map at all times. */
    showNetworkLines: boolean;
    /** Street-level platforms, drawn zoomed in close. */
    showPlatforms: boolean;
    /** Station floor plans, drawn zoomed in close, with their floor switcher. */
    showInteriors: boolean;
    /** Pushes of new disruptions on pinned lines, and their count on the app icon. */
    disruptionPush: boolean;
    /** By city, what the server last got (push endpoint and lines) and when, so unchanged lines aren't sent at every launch. */
    disruptionPushSync: Record<string, DisruptionPushSync>;
    stopTypeFilter: string[];
    departureSort: 'line' | 'departure';
    routeTypeFilter: string[];
    favoriteStops: FavoriteStop[];
    favoriteLines: FavoriteLine[];
    searchHistory: SearchHistoryItem[];
    mapBaseStyle: 'nolabels' | 'labels';
    selectedCity: string;
    requireAirConditioned: boolean;
    requireWheelchairAccessible: boolean;
    colorVehiclesByDelay: boolean;
    delayFilter: string[];
    statsTab: 'screen' | 'network';
    statsViewMode: 'overview' | 'vehicles';
    /** The favourites panel's tab, shown when both lines and stops are pinned. */
    favoritesTab: 'lines' | 'stops';
    /** The mobile home sheet's sections in the user's order, each shown or hidden. */
    homeSections: readonly HomeSectionSetting[];
    hasSeenWelcome: boolean;
    hasSeenInstallPrompt: boolean;
    /** How often live vehicles and departures refresh. */
    refreshIntervalS: RefreshIntervalS;
    /** Hidden regions this device may pick from the city list, unlocked by opening `?beta=<slug>`. */
    unlockedCities: string[];
    /** The desktop detail panel's width the user dragged it to; 0 keeps the default. */
    sidebarWidthPx: number;
}

interface PreferencesActions {
    setShowVehicles: (show: boolean) => void;
    setShowStops: (show: boolean) => void;
    setShowStopLabels: (show: boolean) => void;
    setShowPointsOfSale: (show: boolean) => void;
    setShowAlertsOnMap: (show: boolean) => void;
    setShowNetworkLines: (show: boolean) => void;
    setShowPlatforms: (show: boolean) => void;
    setShowInteriors: (show: boolean) => void;
    setDisruptionPush: (on: boolean) => void;
    markDisruptionPushSynced: (city: string, sync: DisruptionPushSync | null) => void;
    setStopTypeFilter: (filter: string[]) => void;
    setHasSeenWelcome: (seen: boolean) => void;
    setHasSeenInstallPrompt: (seen: boolean) => void;
    setDepartureSort: (sort: 'line' | 'departure') => void;
    /** Puts everything the map options offer back to its default. */
    resetMapOptions: () => void;
    setRouteTypeFilter: (filter: string[]) => void;
    setMapBaseStyle: (style: 'nolabels' | 'labels') => void;
    setSelectedCity: (city: string) => void;
    unlockCity: (city: string) => void;
    /** Pins `pin`, or unpins it when pinned. */
    toggleFavorite: (pin: FavoriteStop) => void;
    toggleFavoriteLine: (line: FavoriteLine) => void;
    /** Puts the pinned lines the panel shows in this order. */
    reorderFavoriteLines: (shown: FavoriteLine[]) => void;
    /** Puts the pinned stops the panel shows in this order. */
    reorderFavoriteStops: (shown: FavoriteStop[]) => void;
    /** Unpins a stop pinned under any of these ids. */
    removeFavoriteStops: (pins: FavoriteStop[]) => void;
    /** Undoes an unpin: puts each pin back at the index it had. */
    restoreFavoriteLines: (removed: { item: FavoriteLine; index: number }[]) => void;
    restoreFavoriteStops: (removed: { item: FavoriteStop; index: number }[]) => void;
    addToHistory: (baseItem: SearchHistoryBase) => void;
    clearHistory: () => void;
    /** Undoes a clear: the cleared entries follow any searched since. */
    restoreHistory: (cleared: SearchHistoryItem[]) => void;
    toggleRequireAirConditioned: () => void;
    toggleRequireWheelchairAccessible: () => void;
    clearVehicleFilters: () => void;
    setColorVehiclesByDelay: (enabled: boolean) => void;
    setDelayFilter: (filter: string[]) => void;
    setStatsTab: (tab: 'screen' | 'network') => void;
    setStatsViewMode: (mode: 'overview' | 'vehicles') => void;
    setFavoritesTab: (tab: 'lines' | 'stops') => void;
    setHomeSections: (sections: readonly HomeSectionSetting[]) => void;
    setRefreshIntervalS: (seconds: RefreshIntervalS) => void;
    setSidebarWidthPx: (width: number) => void;
}

export interface PreferencesStore extends PreferencesState {
    actions: PreferencesActions;
}

const PERSISTED_KEYS = [
    'showVehicles',
    'showStops',
    'showStopLabels',
    'showPointsOfSale',
    'showAlertsOnMap',
    'showNetworkLines',
    'showPlatforms',
    'showInteriors',
    'disruptionPush',
    'disruptionPushSync',
    'stopTypeFilter',
    'departureSort',
    'mapBaseStyle',
    'favoriteStops',
    'favoriteLines',
    'searchHistory',
    'selectedCity',
    'routeTypeFilter',
    'requireAirConditioned',
    'requireWheelchairAccessible',
    'colorVehiclesByDelay',
    'delayFilter',
    'hasSeenWelcome',
    'hasSeenInstallPrompt',
    'unlockedCities',
    'refreshIntervalS',
    'favoritesTab',
    'homeSections',
    'sidebarWidthPx',
] as const satisfies ReadonlyArray<keyof PreferencesState>;

type PersistedPreferences = Pick<PreferencesState, typeof PERSISTED_KEYS[number]>;

const ALLOWED_VALUES: Partial<Record<keyof PersistedPreferences, readonly string[]>> = {
    departureSort: ['line', 'departure'],
    mapBaseStyle: ['nolabels', 'labels'],
    favoritesTab: ['lines', 'stops'],
};

const coordinatesSchema = z.tuple([z.number(), z.number()]);

/** Each stored entry is checked on its own, so one corrupt entry is dropped instead of the whole list. */
const searchHistoryItemSchema = z.discriminatedUnion('type', [
    z.looseObject({ type: z.literal('stop'), timestamp: z.number(), stop_id: z.string(), stop_name: z.string() }),
    z.looseObject({ type: z.literal('line'), timestamp: z.number(), lines: z.array(z.string()) }),
    z.looseObject({ type: z.literal('place'), timestamp: z.number(), place_id: z.string(), name: z.string(), coordinates: coordinatesSchema }),
    z.looseObject({ type: z.literal('pos'), timestamp: z.number(), pos_id: z.string(), name: z.string(), coordinates: coordinatesSchema }),
]);

const favoriteLineSchema = z.looseObject({ city: z.string(), stopId: z.string(), line: z.string(), headsign: z.string() });

const favoriteStopSchema = z.looseObject({ city: z.string(), stopId: z.string() });

const homeSectionSchema = z.looseObject({ id: z.string(), isHidden: z.boolean() });

const stringArraySchema = z.array(z.string());

const disruptionPushSyncSchema = z.record(z.string(), z.object({ key: z.string(), at: z.number() }));

/** The entries of a stored list that pass `schema`; null when the stored value is not a list at all. */
const validEntries = <T,>(value: unknown, schema: z.ZodMiniType<unknown, T>): T[] | null =>
    Array.isArray(value) ? value.filter((entry): entry is T => z.validate(schema, entry)) : null;

/** The hidden region `?beta=<slug>` in the page URL unlocks, so testers can switch to it from the city list. */
export const getUrlUnlockedCity = (): string | null => {
    if (typeof window === 'undefined') return null;
    const slug = new URLSearchParams(window.location.search).get('beta');
    return slug && FRONTEND_CITIES_CONFIG[slug]?.isHidden ? slug : null;
};

/**
 * The city in the page URL; it wins over the stored one so the first render already fetches that city. A reloaded stop
 * or trip, which may be another network's, keeps the region it was open in.
 */
const getUrlCitySlug = (): string | null => {
    if (typeof window === 'undefined') return null;
    const { pathname } = window.location;
    const region = detailCityOf(pathname) ? entryRegion() : null;
    if (region && FRONTEND_CITIES_CONFIG[region]) return region;
    const { city } = matchRoutePath(pathname);
    return city && FRONTEND_CITIES_CONFIG[city] ? city : null;
};

/** Takes each stored value only if it has the default's shape, so a corrupt or outdated entry falls back instead of crashing. */
export const mergePersisted = (persisted: unknown, current: PreferencesStore): PreferencesStore => {
    if (!persisted || typeof persisted !== 'object') return current;
    const merged: Record<string, unknown> = { ...current };

    for (const key of PERSISTED_KEYS) {
        const value: unknown = Reflect.get(persisted, key);
        const fallback = current[key];
        if (value === undefined) continue;
        if (key === 'sidebarWidthPx') {
            if (typeof value === 'number') merged[key] = storedSidebarWidth(value);
        } else if (key === 'refreshIntervalS') {
            if (REFRESH_INTERVAL_OPTIONS_S.some(option => option === value)) merged[key] = value;
        } else if (key === 'selectedCity') {
            if (typeof value === 'string' && FRONTEND_CITIES_CONFIG[value]) merged[key] = value;
        } else if (key === 'searchHistory') {
            const history = validEntries(value, searchHistoryItemSchema);
            if (history) merged[key] = firstUnique(history, searchHistoryKey, Infinity);
        } else if (key === 'favoriteStops') {
            const pins = validEntries(value, favoriteStopSchema);
            if (pins) merged[key] = pins.map((pin): FavoriteStop => ({ city: pin.city, stopId: pin.stopId }));
        } else if (key === 'favoriteLines') {
            const favorites = validEntries(value, favoriteLineSchema);
            if (favorites) merged[key] = favorites;
        } else if (key === 'homeSections') {
            const sections = validEntries(value, homeSectionSchema);
            if (sections) merged[key] = homeLayout(sections.map(({ id, isHidden }) => ({ id, isHidden })), HOME_SECTION_ORDER);
        } else if (key === 'disruptionPushSync') {
            if (z.validate(disruptionPushSyncSchema, value)) merged[key] = value;
        } else if (Array.isArray(fallback)) {
            if (z.validate(stringArraySchema, value)) merged[key] = value;
        } else if (typeof value === typeof fallback && (!ALLOWED_VALUES[key] || ALLOWED_VALUES[key].some(allowed => allowed === value))) {
            merged[key] = value;
        }
    }
    merged.selectedCity = getUrlCitySlug() ?? merged.selectedCity;
    return merged as unknown as PreferencesStore;
};

/** What the map options switch on and off, as a new user has it. */
const MAP_LAYER_DEFAULTS: Pick<PreferencesState, 'showVehicles' | 'showStops' | 'showStopLabels' | 'showPointsOfSale' | 'showAlertsOnMap' | 'showNetworkLines' | 'showPlatforms' | 'showInteriors' | 'mapBaseStyle' | 'colorVehiclesByDelay'> = {
    showVehicles: true,
    showStops: true,
    showStopLabels: true,
    showPointsOfSale: false,
    showAlertsOnMap: true,
    showNetworkLines: true,
    showPlatforms: true,
    showInteriors: true,
    mapBaseStyle: 'labels',
    colorVehiclesByDelay: false,
};

const NO_MAP_FILTERS: Pick<PreferencesState, 'routeTypeFilter' | 'delayFilter' | 'stopTypeFilter'> = { routeTypeFilter: [], delayFilter: [], stopTypeFilter: [] };

export const usePreferencesStore = create<PreferencesStore>()(
    persist(
        (set) => ({
            ...MAP_LAYER_DEFAULTS,
            ...NO_MAP_FILTERS,
            disruptionPush: false,
            disruptionPushSync: {},
            departureSort: 'departure',
            favoriteStops: [],
            favoriteLines: [],
            searchHistory: [],
            selectedCity: getUrlCitySlug() ?? getDefaultCitySlug(),
            requireAirConditioned: false,
            requireWheelchairAccessible: false,
            statsTab: 'screen',
            statsViewMode: 'overview',
            favoritesTab: 'lines',
            homeSections: HOME_SECTION_ORDER.map(id => ({ id, isHidden: false })),
            unlockedCities: [getUrlUnlockedCity()].filter((slug): slug is string => slug !== null),
            hasSeenWelcome: false,
            hasSeenInstallPrompt: false,
            refreshIntervalS: TRANSIT_REFRESH_S,
            sidebarWidthPx: 0,

            actions: {
                setShowVehicles: (show) => set({ showVehicles: show }),
                setShowStops: (show) => set({ showStops: show }),
                setShowStopLabels: (show) => set({ showStopLabels: show }),
                setShowPointsOfSale: (show) => set({ showPointsOfSale: show }),
                setShowAlertsOnMap: (show) => set({ showAlertsOnMap: show }),
                setShowNetworkLines: (show) => set({ showNetworkLines: show }),
                setShowPlatforms: (show) => set({ showPlatforms: show }),
                setShowInteriors: (show) => set({ showInteriors: show }),
                setDisruptionPush: (on) => set({ disruptionPush: on }),
                markDisruptionPushSynced: (city, sync) => set((state) => {
                    const { [city]: _previous, ...others } = state.disruptionPushSync;
                    return { disruptionPushSync: sync ? { ...others, [city]: sync } : others };
                }),
                setStopTypeFilter: (filter) => set({ stopTypeFilter: filter }),
                setHasSeenWelcome: (seen) => set({ hasSeenWelcome: seen }),
                setHasSeenInstallPrompt: (seen) => set({ hasSeenInstallPrompt: seen }),
                setDepartureSort: (sort) => set({ departureSort: sort }),
                resetMapOptions: () => set({ ...MAP_LAYER_DEFAULTS, ...NO_MAP_FILTERS }),
                setRouteTypeFilter: (filter) => set({ routeTypeFilter: filter }),
                setMapBaseStyle: (style) => set({ mapBaseStyle: style }),
                setSelectedCity: (city) => set({ selectedCity: city }),
                unlockCity: (city) => set((state) => (state.unlockedCities.includes(city) ? state : { unlockedCities: [...state.unlockedCities, city] })),
                toggleFavoriteLine: (line) =>
                    set((state) => {
                        const exists = state.favoriteLines.some(f => isSameFavoriteLine(f, line));
                        return {
                            favoriteLines: exists
                                ? state.favoriteLines.filter(f => !isSameFavoriteLine(f, line))
                                : [...state.favoriteLines, line],
                        };
                    }),
                reorderFavoriteLines: (shown) => set((state) => {
                    const favoriteLines = reorderShown(state.favoriteLines, shown);
                    return favoriteLines === state.favoriteLines ? state : { favoriteLines };
                }),
                reorderFavoriteStops: (shown) => set((state) => {
                    const favoriteStops = reorderShown(state.favoriteStops, shown);
                    return favoriteStops === state.favoriteStops ? state : { favoriteStops };
                }),
                removeFavoriteStops: (pins) => set((state) => ({ favoriteStops: state.favoriteStops.filter(f => !pins.some(pin => isSameFavoriteStop(f, pin))) })),
                restoreFavoriteLines: (removed) => set((state) => {
                    const favoriteLines = restoreAt(state.favoriteLines, removed, isSameFavoriteLine);
                    return favoriteLines === state.favoriteLines ? state : { favoriteLines: [...favoriteLines] };
                }),
                restoreFavoriteStops: (removed) => set((state) => {
                    const favoriteStops = restoreAt(state.favoriteStops, removed, isSameFavoriteStop);
                    return favoriteStops === state.favoriteStops ? state : { favoriteStops: [...favoriteStops] };
                }),
                toggleFavorite: (pin) =>
                    set((state) => {
                        const exists = state.favoriteStops.some(f => isSameFavoriteStop(f, pin));
                        return { favoriteStops: exists ? state.favoriteStops.filter(f => !isSameFavoriteStop(f, pin)) : [...state.favoriteStops, pin] };
                    }),
                addToHistory: (baseItem) =>
                    set((state) => {
                        const newItem: SearchHistoryItem = { ...baseItem, timestamp: Date.now() };
                        const newKey = searchHistoryKey(newItem);
                        const rest = state.searchHistory.filter(item => searchHistoryKey(item) !== newKey);
                        return { searchHistory: [newItem, ...rest].slice(0, PREFERENCES_LIMITS.SEARCH_HISTORY) };
                    }),
                clearHistory: () => set({ searchHistory: [] }),
                restoreHistory: (cleared) => set((state) => ({
                    searchHistory: firstUnique([...state.searchHistory, ...cleared], searchHistoryKey, PREFERENCES_LIMITS.SEARCH_HISTORY),
                })),
                toggleRequireAirConditioned: () => set((state) => ({ requireAirConditioned: !state.requireAirConditioned })),
                toggleRequireWheelchairAccessible: () => set((state) => ({ requireWheelchairAccessible: !state.requireWheelchairAccessible })),
                clearVehicleFilters: () => set({ requireAirConditioned: false, requireWheelchairAccessible: false }),
                setColorVehiclesByDelay: (enabled) => set({ colorVehiclesByDelay: enabled }),
                setDelayFilter: (filter) => set({ delayFilter: filter }),
                setStatsTab: (tab) => set({ statsTab: tab }),
                setStatsViewMode: (mode) => set({ statsViewMode: mode }),
                setFavoritesTab: (tab) => set({ favoritesTab: tab }),
                setHomeSections: (homeSections) => set({ homeSections }),
                setRefreshIntervalS: (refreshIntervalS) => set({ refreshIntervalS }),
                setSidebarWidthPx: (sidebarWidthPx) => set({ sidebarWidthPx }),
            },
        }),
        {
            name: 'departs-preferences', // Prefix for all keys or single key if using default storage
            storage: createJSONStorage(() => localStorage),
            partialize: (state) => Object.fromEntries(PERSISTED_KEYS.map(key => [key, state[key]])) as PersistedPreferences,
            merge: mergePersisted,
        }
    )
);

/** Whether a filter leaves some vehicles or stops off the map. */
export const isMapFiltered = (s: PreferencesStore): boolean =>
    s.routeTypeFilter.length > 0 || s.delayFilter.length > 0 || s.stopTypeFilter.length > 0;

/** Whether anything the map options offer differs from its default. */
export const isMapCustomized = (s: PreferencesStore): boolean =>
    isMapFiltered(s) || (Object.keys(MAP_LAYER_DEFAULTS) as Array<keyof typeof MAP_LAYER_DEFAULTS>).some(key => s[key] !== MAP_LAYER_DEFAULTS[key]);
