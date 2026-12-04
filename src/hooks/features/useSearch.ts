import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { navigate } from '@/lib/history';
import { paths } from '@/lib/routes';
import { useStopSearch } from '@/hooks/derived/useStopSearch';
import { usePosSearch } from '@/hooks/derived/usePosSearch';
import { useGeocoding, useRememberedPlace, type GeocodingResult } from '@/hooks/data/useGeocoding';
import { useStops } from '@/hooks/data/useStops';
import { useOverlayNetworks } from '@/hooks/data/useOverlayNetworks';
import { useNetworksInView } from '@/hooks/derived/useNetworksInView';
import { useVehicles } from '@/hooks/data/useVehicles';
import { useRouteMetadata } from '@/hooks/data/useRouteMetadata';
import { useHistorySelect } from '@/hooks/features/useHistorySelect';
import { usePreferencesStore } from '@/state/preferencesStore';
import { useViewportStore } from '@/state/viewportStore';
import { useMapMetadataStore } from '@/state/mapMetadataStore';
import { useGeolocationStore } from '@/state/geolocationStore';
import { useSelectionStore } from '@/state/selectionStore';
import { lineBadges, parseLineQuery } from '@/domain/routes';
import { favoriteStopsIn, historyWithStops, pinnedStops, searchableStops, searchStops, stopHistoryEntry } from '@/domain/stops';
import { unionBounds, type Box } from '@/domain/cities';
import { FRONTEND_CITIES_CONFIG } from '@/config/cities';
import { searchVehicles } from '@/domain/vehicles';
import type { PosSearchResult } from '@/domain/pointsOfSale';
import { MAP_CAMERA } from '@/config/map';
import { memoizeLast } from '@/lib/memoize';
import type { SearchHistoryItem, Stop, VehicleFeature } from '@/types';

/** What a pick did: opened a panel for it, or changed the map (a line filter or a place pin). */
const shownHistory = memoizeLast(historyWithStops);
const searchable = memoizeLast(searchableStops);
/** The area places are searched in: the selected city's and its neighbours' in view, as Photon's `bbox`. */
const boundsOf = (slug: string): Box[] => {
    const bounds = FRONTEND_CITIES_CONFIG[slug]?.bounds;
    return bounds ? [bounds] : [];
};
const searchArea = memoizeLast((city: string, neighbours: readonly string[]): string =>
    unionBounds([city, ...neighbours].flatMap(boundsOf)).join(','));

export type SearchPick = 'panel' | 'map';

/**
 * The search box's state and results, and what picking each kind of result does.
 * `onPicked` hears every pick, after the search text is set to what the box should keep.
 */
export const useSearch = (isOpen: boolean, onPicked: (pick: SearchPick) => void) => {
    const { t } = useTranslation();
    const favoriteStops = usePreferencesStore(s => s.favoriteStops);
    const storedHistory = usePreferencesStore(s => s.searchHistory);
    const selectedCity = usePreferencesStore(s => s.selectedCity);
    const { addToHistory } = usePreferencesStore(s => s.actions);

    const activeFilter = useViewportStore(s => s.routeFilter);
    const selectedPlaceId = useViewportStore(s => s.selectedPlaceId);
    const { setRouteFilter, setSelectedPlaceId } = useViewportStore(s => s.actions);
    const selectedPlace = useRememberedPlace(selectedPlaceId);

    const flyTo = useMapMetadataStore(s => s.actions.flyTo);
    const userLocation = useGeolocationStore(s => s.userLocation);
    const setIsFollowing = useSelectionStore(s => s.actions.setIsFollowing);

    const { model } = useStops();
    const neighbours = useNetworksInView();
    const overlay = useOverlayNetworks(neighbours).networks;
    const { query, setQuery, results: stopResults, searchIndex } = useStopSearch(searchable(model, overlay));
    const geocodingResults = useGeocoding(query, userLocation, searchArea(selectedCity, neighbours));
    const posResults = usePosSearch(query, isOpen);

    const pinnedStopList = useMemo(() => pinnedStops(model, favoriteStopsIn(favoriteStops, selectedCity)).flatMap(pin => pin.stop.stop ?? []), [model, favoriteStops, selectedCity]);
    const searchHistory = shownHistory(storedHistory, model, selectedCity);
    const pinnedStopIds = useMemo(() => new Set(pinnedStopList.map(stop => stop.id)), [pinnedStopList]);

    const { byName: routesByName } = useRouteMetadata();
    const queryLines = useMemo(() => parseLineQuery(query, routesByName), [query, routesByName]);
    const queryLineBadges = useMemo(() => queryLines && lineBadges(queryLines, routesByName), [queryLines, routesByName]);
    const activeFilterBadges = useMemo(() => activeFilter && lineBadges(activeFilter, routesByName), [activeFilter, routesByName]);

    const { networkVehicles } = useVehicles();
    const vehicleResults = useMemo(() => searchVehicles(query, networkVehicles), [query, networkVehicles]);

    const lineFilterLabel = activeFilter ? t('search.lineFilter', { line: activeFilter.join(', '), count: activeFilter.length }) : null;

    const flyToResult = (center: [number, number]) => flyTo({ center, zoom: MAP_CAMERA.STOP_SELECT_ZOOM, duration: MAP_CAMERA.FLY_MS });

    // A new pick replaces the pinned place, unless it is a place itself or only filters lines.
    const finish = (pick: SearchPick, keep = '', keepsPlace = false) => {
        if (!keepsPlace && selectedPlaceId) setSelectedPlaceId(null);
        setQuery(keep);
        onPicked(pick);
    };

    // A neighbour's stop opens in its own network.
    const selectStop = (stop: Stop) => {
        const city = stop.city ?? selectedCity;
        flyToResult(stop.pos);
        navigate(paths.stop(city, stop.id));
        addToHistory(stopHistoryEntry(stop, city));
        finish('panel');
    };

    const selectHistoryItem = useHistorySelect();
    const selectHistory = (item: SearchHistoryItem) => {
        const keep = selectHistoryItem(item);
        const onMap = item.type === 'line' || item.type === 'place';
        finish(onMap ? 'map' : 'panel', keep, onMap);
    };

    const selectLine = (lines: string[]) => {
        setRouteFilter(lines);
        addToHistory({ type: 'line', city_slug: selectedCity, lines });
        finish('map', '', true);
    };

    const selectVehicle = (vehicle: VehicleFeature) => {
        const { gtfs_trip_id, vehicle_id } = vehicle.properties;
        setIsFollowing(true);
        navigate(paths.trip(selectedCity, gtfs_trip_id, vehicle_id));
        finish('panel');
    };

    const selectPos = ({ pos }: PosSearchResult) => {
        flyToResult([pos.lon, pos.lat]);
        navigate(paths.pos(selectedCity, pos.id));
        addToHistory({
            type: 'pos',
            city_slug: selectedCity,
            pos_id: pos.id,
            name: pos.name,
            subtitle: t(`pos.types.${pos.type}`, pos.type),
            coordinates: [pos.lon, pos.lat],
        });
        finish('panel');
    };

    const selectPlace = (result: GeocodingResult) => {
        navigate(paths.city(selectedCity));
        flyToResult(result.coordinates);
        setSelectedPlaceId(result.id);
        addToHistory({
            type: 'place',
            city_slug: selectedCity,
            place_id: result.id,
            name: result.name,
            subtitle: result.subtitle,
            coordinates: result.coordinates,
        });
        finish('map', result.name, true);
    };

    /**
     * The pick the Enter key makes: a line filter for a line number, else the best stop, else a vehicle.
     * Stops are searched afresh because the shown results can still belong to the text before the last keystroke.
     */
    const selectTopResult = () => {
        if (queryLines) return selectLine(queryLines);
        const topStop = query ? searchStops(searchIndex, query)[0] : undefined;
        if (topStop) return selectStop(topStop);
        if (vehicleResults[0]) selectVehicle(vehicleResults[0]);
    };

    /** Drops the line filter and the place pin, and empties the box. */
    const clearSelection = () => {
        if (activeFilter) setRouteFilter(null);
        if (selectedPlaceId) setSelectedPlaceId(null);
        setQuery('');
    };

    return {
        query, setQuery,
        stopResults, pinnedStopList, pinnedStopIds, searchHistory,
        vehicleResults, posResults, geocodingResults, queryLines, queryLineBadges,
        activeFilter, activeFilterBadges, lineFilterLabel, selectedPlace, selectedPlaceId,
        selectStop, selectHistory, selectLine, selectVehicle, selectPos, selectPlace, selectTopResult,
        clearSelection, setRouteFilter, setSelectedPlaceId,
    };
};
