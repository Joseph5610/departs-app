import { useMemo } from 'react';
import { useQuery, keepPreviousData, queryOptions, type QueryClient, type QueryKey } from '@tanstack/react-query';
import { type VehicleCollection, AppErrorCode, createAppError, type AppError } from '@/types';
import type { AppNetworkFleets } from '@shared/api';
import { useViewportStore } from '@/state/viewportStore';
import { usePreferencesStore } from '@/state/preferencesStore';
import { useEnrichmentStore } from '@/state/enrichmentStore';
import { enrichVehicleCollection } from '@/domain/realtime';
import { enrichVehicleRouteMetadata, readNetworkFleets, fleetOf, type NetworkFleets, indexVehicles, filterVehiclesToView, estimateFleetDelays, withEstimatedPatches, indexStopTimeSlice } from '@/domain/vehicles';
import { memoizeLast } from '@/lib/memoize';
import { useRouteMetadata } from './useRouteMetadata';
import { useCityConfig } from './useCities';
import { useStopTimeSlice } from './useStopTimeSlice';
import { useFleetRegions, type FleetScope } from './useFleetRegions';
import { LIVE_FETCH_OPTIONS, QUERY_TIMING_MS, LIVE_VEHICLES_CONFIG } from '@/config/data';
import { apiFetch } from '@/lib/apiClient';
import { queryKeys } from '@/lib/queryKeys';

/**
 * The fleets of the selected city and the other networks in view (`useFleetRegions`), in one request, each read on
 * its own (`readNetworkFleets`). The selected city's `upstream_offline` answer is thrown while its recent
 * positions are held, so it is retried and one failed backend refresh does not blank the map; past
 * MAX_KEPT_AGE_MS it is shown. Another network's outage keeps its last positions quietly.
 */
const fetchFleets = async (selectedCity: string, { regions, bounds }: FleetScope, client: QueryClient, queryKey: QueryKey): Promise<NetworkFleets> => {
    const view = bounds ? `&whole=${selectedCity}&bounds=${bounds}` : '';
    const answer = await apiFetch<AppNetworkFleets>(`/vehicles?regions=${regions}${view}`, LIVE_FETCH_OPTIONS);
    const previous = client.getQueryData<NetworkFleets>(queryKey);
    const { fleets, held } = readNetworkFleets(answer, previous, Date.now(), LIVE_VEHICLES_CONFIG.MAX_KEPT_AGE_MS);
    if (held.includes(selectedCity)) throw createAppError('Vehicle source offline', { code: AppErrorCode.UPSTREAM_ERROR, isUpstream: true });
    return fleets;
};

/**
 * One query for the map, the stats views and the other networks' vehicles. Its URL names the networks in view
 * and, only with others than the selected one, the tile-snapped view they are cut to, so clients looking at the
 * same area share it and the edge cache answers most polls.
 */
export const networkVehiclesQueryOptions = (selectedCity: string, scope: FleetScope, refreshMs: number) => queryOptions<NetworkFleets, AppError>({
    queryKey: queryKeys.vehicles(selectedCity, scope.regions, scope.bounds),
    queryFn: ({ client, queryKey }) => fetchFleets(selectedCity, scope, client, queryKey),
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
export const networkVehiclesReaderOptions = (selectedCity: string, scope: FleetScope) => queryOptions<NetworkFleets, AppError>({
    ...networkVehiclesQueryOptions(selectedCity, scope, 0),
    refetchInterval: false,
    refetchOnMount: false,
});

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
    const scope = useFleetRegions();
    const { data, dataUpdatedAt } = useQuery({
        ...networkVehiclesReaderOptions(selectedCity, scope),
        enabled: enabled && !!scope.regions,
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
    const scope = useFleetRegions();
    const query = useQuery({
        ...networkVehiclesQueryOptions(selectedCity, scope, refreshMs),
        enabled: !!scope.regions,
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
