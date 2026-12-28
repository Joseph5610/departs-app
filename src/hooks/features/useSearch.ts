import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { navigate } from '@/lib/history';
import { paths } from '@/lib/routes';
import { useStopSearch } from '@/hooks/derived/useStopSearch';
import { usePosSearch } from '@/hooks/derived/usePosSearch';
import { useGeocoding, useRememberedPlace, type GeocodingResult } from '@/hooks/data/useGeocoding';
import { useCityConfig } from '@/hooks/data/useCities';
import { useStops } from '@/hooks/data/useStops';
import { useOverlayFleets, useOverlayStops } from '@/hooks/data/useOverlayNetworks';
import { useNetworksInView, useProminentNetworks } from '@/hooks/derived/useNetworksInView';
import { useVehicles } from '@/hooks/data/useVehicles';
import { useRouteMetadata, useRouteMetadataOf } from '@/hooks/data/useRouteMetadata';
import { useHistorySelect } from '@/hooks/features/useHistorySelect';
import { useOpenVehicle } from '@/hooks/features/useOpenVehicle';
import { usePreferencesStore } from '@/state/preferencesStore';
import { useViewportStore } from '@/state/viewportStore';
import { useMapMetadataStore } from '@/state/mapMetadataStore';
import { findLines, lineBadges, type FoundLines } from '@/domain/routes';
import { favoriteStopsIn, historyWithStops, pinnedStops, searchableStops, searchStops, stopHistoryEntry } from '@/domain/stops';
import { searchNetworkVehicles } from '@/domain/vehicles';
import type { PosSearchResult } from '@/domain/pointsOfSale';
import { MAP_CAMERA } from '@/config/map';
import { memoizeLast } from '@/lib/memoize';
import type { SearchHistoryItem, Stop, VehicleFeature } from '@/types';

/** What a pick did: opened a panel for it, or changed the map (a line filter or a place pin). */
const shownHistory = memoizeLast(historyWithStops);
const searchable = memoizeLast(searchableStops);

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
    const openVehicle = useOpenVehicle();

    const { model } = useStops();
    const neighbours = useNetworksInView();
    const prominent = useProminentNetworks();
    const { networks: overlay, places, isLoading: isLoadingStops } = useOverlayStops(neighbours, isOpen);
    const { query, setQuery, results: stopResults, searchIndex } = useStopSearch(searchable(selectedCity, model, overlay, places));
    const geocodingResults = useGeocoding(query, useCityConfig().center);
    const posResults = usePosSearch(query, isOpen);

    const pinnedStopList = useMemo(() => pinnedStops(model, favoriteStopsIn(favoriteStops, selectedCity)).flatMap(pin => pin.stop.stop ?? []), [model, favoriteStops, selectedCity]);
    const searchHistory = shownHistory(storedHistory, model, selectedCity);
    const pinnedStopIds = useMemo(() => new Set(pinnedStopList.map(stop => stop.id)), [pinnedStopList]);

    const { byName: routesByName } = useRouteMetadata();
    const neighbourRoutes = useRouteMetadataOf(neighbours);
    const neighbourLines = useMemo(() => [...neighbourRoutes].map(([city, { byName }]) => ({ city, lines: byName, isProminent: prominent.includes(city) })), [neighbourRoutes, prominent]);
    const queryLines = useMemo(() => findLines(query, routesByName, neighbourLines), [query, routesByName, neighbourLines]);
    const activeFilterBadges = useMemo(
        () => activeFilter && (findLines(activeFilter.join(','), routesByName, neighbourLines)?.badges ?? lineBadges(activeFilter, routesByName)),
        [activeFilter, routesByName, neighbourLines]);

    const { networkVehicles } = useVehicles();
    const neighbourFleets = useOverlayFleets();
    const vehicleResults = useMemo(() => searchNetworkVehicles(query, networkVehicles, neighbourFleets), [query, networkVehicles, neighbourFleets]);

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

    const selectLine = ({ names, city }: FoundLines) => {
        setRouteFilter(names);
        addToHistory({ type: 'line', city_slug: city ?? selectedCity, lines: names });
        finish('map', '', true);
    };

    const selectVehicle = (vehicle: VehicleFeature) => {
        const { gtfs_trip_id, vehicle_id, city_slug } = vehicle.properties;
        openVehicle(city_slug ?? selectedCity, gtfs_trip_id, vehicle_id);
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
        flyTo({ center: result.coordinates, zoom: MAP_CAMERA.STOP_SELECT_ZOOM, duration: MAP_CAMERA.FLY_MS }, { movesRegion: true });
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
        query, setQuery, selectedCity,
        stopResults, isLoadingStops, pinnedStopList, pinnedStopIds, searchHistory,
        vehicleResults, posResults, geocodingResults, queryLines,
        activeFilter, activeFilterBadges, lineFilterLabel, selectedPlace, selectedPlaceId,
        selectStop, selectHistory, selectLine, selectVehicle, selectPos, selectPlace, selectTopResult,
        clearSelection, setRouteFilter, setSelectedPlaceId,
    };
};
