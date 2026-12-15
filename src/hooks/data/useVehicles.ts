import { useMemo } from 'react';
import { useQuery, keepPreviousData, queryOptions, type QueryClient, type QueryKey } from '@tanstack/react-query';
import { type VehicleCollection, AppErrorCode, createAppError, type AppError } from '@/types';
import type { AppNetworkFleets } from '@shared/api';
import { useViewportStore } from '@/state/viewportStore';
import { usePreferencesStore } from '@/state/preferencesStore';
import { useEnrichmentStore } from '@/state/enrichmentStore';
import { enrichVehicleCollection } from '@/domain/realtime';
import { enrichVehicleRouteMetadata, readNetworkFleets, fleetOf, fleetPollPath, recutPath, withRecutFleets, isFleetDown, type NetworkFleets, indexVehicles, filterVehiclesToView, estimateFleetDelays, withEstimatedPatches, indexStopTimeSlice } from '@/domain/vehicles';
import { memoizeLast } from '@/lib/memoize';
import { useRouteMetadata } from './useRouteMetadata';
import { useCityConfig } from './useCities';
import { useStopTimeSlice } from './useStopTimeSlice';
import { useFleetRegions } from './useFleetRegions';
import { fleetCutBounds } from '@/lib/map/view';
import { LIVE_FETCH_OPTIONS, QUERY_TIMING_MS, LIVE_VEHICLES_CONFIG } from '@/config/data';
import { apiFetch } from '@/lib/apiClient';
import { queryKeys } from '@/lib/queryKeys';

/** The view each cached poll's other networks were cut to, so a pan recuts them only once the view really moved. */
const cutOf = new WeakMap<NetworkFleets, string | null>();

/** The view, read when a request starts, so panning never re-keys the poll. */
const currentCutBounds = () => {
    const { debouncedBounds, viewBox } = useViewportStore.getState();
    return fleetCutBounds(debouncedBounds, viewBox);
};

const offline = () => createAppError('Vehicle source offline', { code: AppErrorCode.UPSTREAM_ERROR, isUpstream: true });

/**
 * The fleets of the selected city and the other networks in view (`useFleetRegions`), in one request, each read on
 * its own (`readNetworkFleets`). The selected city's outage is thrown, so the poll reads as failing and is retried:
 * its recent positions are held meanwhile, so one failed backend refresh does not blank the map; past
 * MAX_KEPT_AGE_MS an `upstream_offline` answer is shown. Another network's outage keeps its last positions quietly.
 */
const fetchFleets = async (selectedCity: string, regions: string, client: QueryClient, queryKey: QueryKey): Promise<NetworkFleets> => {
    const bounds = currentCutBounds();
    const answer = await apiFetch<AppNetworkFleets>(fleetPollPath(regions.split(','), selectedCity, bounds), LIVE_FETCH_OPTIONS);
    const read = readNetworkFleets(answer, client.getQueryData<NetworkFleets>(queryKey), Date.now(), LIVE_VEHICLES_CONFIG.MAX_KEPT_AGE_MS);
    const kept = read.fleets[selectedCity];
    if (isFleetDown(read, selectedCity) && kept?.status !== 'upstream_offline') throw offline();
    cutOf.set(read.fleets, bounds);
    return read.fleets;
};

/**
 * One query for the map, the stats views and the other networks' vehicles. Its key names the networks only: the
 * view the others are cut to is read per request and recut on a pan (`recutOtherFleets`), so a pan never refetches
 * the selected city's whole fleet. Its URL is one per set of networks and tile-snapped view, which the edge cache shares.
 */
export const networkVehiclesQueryOptions = (selectedCity: string, regions: string, refreshMs: number) => queryOptions<NetworkFleets, AppError>({
    queryKey: queryKeys.vehicles(selectedCity, regions),
    queryFn: ({ client, queryKey }) => fetchFleets(selectedCity, regions, client, queryKey),
    refetchInterval: refreshMs,
    staleTime: QUERY_TIMING_MS.LIVE_STALE,
    gcTime: QUERY_TIMING_MS.LIVE_GC,
    placeholderData: keepPreviousData,
    // The next poll is the retry: an immediate one only doubles the load on a struggling backend.
    retry: false,
});

/**
 * The same fleet query for a consumer that only reads it (a trip's detail, the push patches): it never polls, as
 * `refetchInterval` runs per subscriber and timers out of step would fetch the fleet once each. The map polls it.
 */
export const networkVehiclesReaderOptions = (selectedCity: string, regions: string) => queryOptions<NetworkFleets, AppError>({
    ...networkVehiclesQueryOptions(selectedCity, regions, 0),
    refetchInterval: false,
    refetchOnMount: false,
});

/**
 * Cuts the other networks of the cached poll to `bounds` once the view moved off the one they were cut to, without
 * the selected city's fleet, which keeps its object and refresh time. A failed recut is left to the next poll.
 */
export const recutOtherFleets = async (client: QueryClient, selectedCity: string, regions: string, bounds: string | null, signal: AbortSignal) => {
    const queryKey = queryKeys.vehicles(selectedCity, regions);
    const cached = client.getQueryData<NetworkFleets>(queryKey);
    const path = recutPath(regions.split(','), selectedCity, bounds);
    if (!cached || !path || cutOf.get(cached) === bounds) return;
    try {
        const answer = await apiFetch<AppNetworkFleets>(path, { ...LIVE_FETCH_OPTIONS, signal });
        const current = client.getQueryData<NetworkFleets>(queryKey);
        if (!current || signal.aborted) return;
        const { fleets } = readNetworkFleets(answer, current, Date.now(), LIVE_VEHICLES_CONFIG.MAX_KEPT_AGE_MS);
        const next = withRecutFleets(current, fleets, selectedCity);
        cutOf.set(next, bounds);
        client.setQueryData(queryKey, next, { updatedAt: client.getQueryState(queryKey)?.dataUpdatedAt });
    } catch {
        // The next poll reads the view anew.
    }
};

const brandNetworkVehicles = memoizeLast(enrichVehicleRouteMetadata);
const indexSlice = memoizeLast(indexStopTimeSlice);
const estimateDelays = memoizeLast(estimateFleetDelays);
const addEstimatedPatches = memoizeLast(withEstimatedPatches);
const enrichNetworkVehicles = memoizeLast(enrichVehicleCollection);
const selectScreenVehicles = memoizeLast(filterVehiclesToView);
const buildVehicleIndexes = memoizeLast(indexVehicles);


/** The push channel's patches with the app's own estimate for `fleet` added, in cities with `estimatesDelay`. */
const usePatchesFor = (fleet: VehicleCollection | null | undefined, fleetUpdatedAt: number) => {
    const selectedCity = usePreferencesStore(s => s.selectedCity);
    const { timezone, estimatesDelay } = useCityConfig();
    const pushByTripId = useEnrichmentStore(s => s.byTripId);
    const byVehicleId = useEnrichmentStore(s => s.byVehicleId);

    const slice = useStopTimeSlice(selectedCity, timezone, !!estimatesDelay, fleetUpdatedAt);
    // Estimated once per fleet poll; each push flush only merges them.
    const estimates = estimateDelays(fleet, indexSlice(slice), timezone, fleetUpdatedAt);
    const byTripId = addEstimatedPatches(estimates, pushByTripId, byVehicleId);

    return useMemo(() => ({ byTripId, byVehicleId }), [byTripId, byVehicleId]);
};

/**
 * The enrichment every live consumer applies, for a consumer that does not need the fleet itself: push
 * channel patches, plus the app's own delay estimate. `enabled: false` keeps it off the fleet poll.
 */
export const useEnrichmentPatches = (enabled = true) => {
    const selectedCity = usePreferencesStore(s => s.selectedCity);
    const regions = useFleetRegions();
    const { data, dataUpdatedAt } = useQuery({
        ...networkVehiclesReaderOptions(selectedCity, regions),
        enabled: enabled && !!regions,
    });
    return usePatchesFor(fleetOf(data, selectedCity), dataUpdatedAt);
};

/**
 * The city's live fleet with push patches applied, as `networkVehicles`, and the part of it in the
 * current map view and filters, as `vehicles`, with the patches themselves for the fleet's other consumers.
 * One query serves the map and the stats views.
 */
export const useVehicles = () => {
    const bounds = useViewportStore(s => s.debouncedBounds);
    const routeFilter = useViewportStore(s => s.routeFilter);
    const routeTypeFilter = usePreferencesStore(s => s.routeTypeFilter);
    const selectedCity = usePreferencesStore(s => s.selectedCity);
    const refreshMs = usePreferencesStore(s => s.refreshIntervalS) * 1000;

    const { byShortName, byId } = useRouteMetadata();

    // Not tied to the map view: the stats views read the same fleet while the map is elsewhere.
    const regions = useFleetRegions();
    const query = useQuery({
        ...networkVehiclesQueryOptions(selectedCity, regions, refreshMs),
        enabled: !!regions,
    });
    const fleet = fleetOf(query.data, selectedCity);
    const { byTripId, byVehicleId } = usePatchesFor(fleet, query.dataUpdatedAt);

    const brandedVehicles = brandNetworkVehicles(fleet, byShortName, byId);
    const networkVehicles = enrichNetworkVehicles(brandedVehicles, byTripId, byVehicleId, query.dataUpdatedAt || 0);
    const screenVehicles = selectScreenVehicles(networkVehicles, bounds, routeFilter, routeTypeFilter);
    // Whole fleet, so off-screen vehicles resolve for the selection, departure boards and connections.
    const { vehicleIndex, tripIndex } = buildVehicleIndexes(networkVehicles);

    return useMemo(() => ({
        vehicles: screenVehicles,
        networkVehicles,
        vehicleIndex,
        tripIndex,
        byTripId,
        byVehicleId,
        isFetching: query.isFetching,
        isError: query.isError,
        error: query.error,
        dataUpdatedAt: query.dataUpdatedAt
    }), [screenVehicles, networkVehicles, vehicleIndex, tripIndex, byTripId, byVehicleId, query.isFetching, query.isError, query.error, query.dataUpdatedAt]);
};
