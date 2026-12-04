import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import type { Departure, Platform } from '@/types';
import { useRouteParams } from '@/hooks/useRouteParams';
import { useSelectionStore } from '@/state/selectionStore';
import { usePreferencesStore } from '@/state/preferencesStore';
import { boardNetworks, computeDelayStats as computeBoardDelayStats, departuresOfNetwork, enrichLiveDepartures, favoriteKeysAt, favoritesFirst as pinFavoriteLines, filterDepartures as filterBoardDepartures, groupDepartures as groupBoardDepartures, withNetworkDepartures, withSharedPlatforms, withStopPlatforms } from '@/domain/departures';
import { memoizeLast } from '@/lib/memoize';
import { canonicalStopId, opensStop } from '@/domain/stops';
import { departuresQueryOptions, useLiveDepartures, useNetworkDepartures } from '@/hooks/data/useDepartures';
import { useResolvedStop, useStops } from '@/hooks/data/useStops';
import { useStopTwin } from './useStopTwin';

const enrichStopDepartures = memoizeLast(enrichLiveDepartures);
const platformsOf = memoizeLast(withStopPlatforms);
const twinPlatformsOf = memoizeLast(withStopPlatforms);
const sharedPlatforms = memoizeLast(withSharedPlatforms);
const NO_PAIRS: ReadonlyArray<readonly [Platform, Platform]> = [];
const withTwinDepartures = memoizeLast(withNetworkDepartures);
const networksOf = memoizeLast(boardNetworks);
const ofNetwork = memoizeLast(departuresOfNetwork);
const filterDepartures = memoizeLast(filterBoardDepartures);
const groupDepartures = memoizeLast(groupBoardDepartures);
const computeDelayStats = memoizeLast(computeBoardDelayStats);
const favoritesFirst = memoizeLast(pinFavoriteLines);

const NO_FAVORITES: ReadonlySet<string> = new Set();

const NO_DEPARTURES: Departure[] = [];

/**
 * The selected stop's board: its departures and those of a neighbouring network at the same place
 * (`useStopTwin`), enriched, filtered and grouped. The derived values are shared between the components
 * that use it (board, header, title) rather than recomputed by each.
 */
export const useStopDepartures = () => {
    const { stopId } = useRouteParams();
    const selectedLine = useSelectionStore(s => s.selectedLine);
    const pickedNetwork = useSelectionStore(s => s.boardNetwork);
    const requireAirConditioned = usePreferencesStore(s => s.requireAirConditioned);
    const requireWheelchairAccessible = usePreferencesStore(s => s.requireWheelchairAccessible);
    const departureSort = usePreferencesStore(s => s.departureSort);
    const selectedCity = usePreferencesStore(s => s.selectedCity);
    const refreshMs = usePreferencesStore(s => s.refreshIntervalS) * 1000;
    const departuresId = useResolvedStop(stopId)?.departuresId ?? null;

    const query = useQuery(departuresQueryOptions(selectedCity, departuresId, refreshMs));
    const twin = useStopTwin();
    const { departures: twinDepartures, isLoading: isTwinLoading } = useNetworkDepartures(twin?.city ?? null, twin?.departuresId ?? null);

    const dataUpdatedAt = query.dataUpdatedAt || 0;
    const { model } = useStops();
    const ownDepartures = useLiveDepartures(platformsOf(query.data?.departures ?? NO_DEPARTURES, model), dataUpdatedAt, enrichStopDepartures);
    // Both networks' departures under the platforms the board's network names, where the two stand on one spot.
    const allDepartures = sharedPlatforms(withTwinDepartures(ownDepartures, twinPlatformsOf(twinDepartures, twin?.model), twin?.city ?? null), twin?.platforms ?? NO_PAIRS);
    const networks = networksOf(allDepartures, selectedCity);
    const boardNetwork = pickedNetwork && networks.includes(pickedNetwork) ? pickedNetwork : null;
    const liveDepartures = ofNetwork(allDepartures, boardNetwork, selectedCity);
    const { filtered, hiddenByVehicleFilters, hasAirConditioningData, hasAccessibilityData, hasRequestStop } = filterDepartures(liveDepartures, selectedLine, requireAirConditioned, requireWheelchairAccessible);
    const favoriteLines = usePreferencesStore(s => s.favoriteLines);
    const favoriteKeys = useMemo(() => {
        const boardId = stopId && canonicalStopId(model, stopId);
        const keys = boardId ? favoriteKeysAt(favoriteLines, selectedCity, id => opensStop(model, id, boardId)) : [];
        return keys.length > 0 ? new Set(keys) : NO_FAVORITES;
    }, [favoriteLines, selectedCity, stopId, model]);
    const groupedDepartures = favoritesFirst(groupDepartures(filtered, departureSort), favoriteKeys);
    const delayStats = computeDelayStats(filtered, dataUpdatedAt);
    const isFiltered = !!selectedLine || (requireAirConditioned && hasAirConditioningData) || (requireWheelchairAccessible && hasAccessibilityData);

    const { data, isError, error, refetch } = query;
    // The board waits for its neighbour's departures too, rather than reflowing when they arrive.
    const isLoading = query.isLoading || isTwinLoading;
    /** The selected network on a board it shares with a neighbour, named on its own rows. */
    const ownNetwork = networks.length > 1 ? selectedCity : undefined;

    return useMemo(() => ({
        data,
        liveDepartures,
        networks,
        boardNetwork,
        ownNetwork,
        isLoading,
        isError,
        error,
        refetch,
        groupedDepartures,
        favoriteKeys,
        delayStats,
        isFiltered,
        selectedLine,
        hasAirConditioningData,
        hasAccessibilityData,
        hasRequestStop,
        hiddenByVehicleFilters,
    }), [data, liveDepartures, networks, boardNetwork, ownNetwork, isLoading, isError, error, refetch, groupedDepartures, favoriteKeys, delayStats, isFiltered, selectedLine, hasAirConditioningData, hasAccessibilityData, hasRequestStop, hiddenByVehicleFilters]);
};
