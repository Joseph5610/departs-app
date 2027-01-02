import { useMemo } from 'react';
import { useQuery, keepPreviousData, queryOptions, type QueryClient, type QueryKey } from '@tanstack/react-query';
import { type VehicleCollection, AppErrorCode, createAppError, type AppError } from '@/types';
import type { AppVehicleCollection } from '@shared/api';
import { useViewportStore } from '@/state/viewportStore';
import { usePreferencesStore } from '@/state/preferencesStore';
import { useEnrichmentStore } from '@/state/enrichmentStore';
import { enrichVehicleCollection, type PatchIndex } from '@/domain/realtime';
import { enrichVehicleRouteMetadata, withPositions, indexVehicles, filterVehiclesToView, estimateFleetDelays, withEstimatedPatches } from '@/domain/vehicles';
import { FEED_OFFLINE_AFTER_MS } from '@shared/vehicleView';
import { indexStopTimes } from '@shared/stopTimes';
import { getOrCreate, memoizeLast } from '@/lib/memoize';
import { useRouteMetadata } from './useRouteMetadata';
import { useCityConfig } from './useCities';
import { useStopTimes } from './useStopTimes';
import { LIVE_FETCH_OPTIONS, QUERY_TIMING_MS } from '@/config/data';
import { apiFetch } from '@/lib/apiClient';
import { queryKeys } from '@/lib/queryKeys';

/**
 * One network's whole fleet. An `upstream_offline` answer is thrown while recent positions are held, so it
 * is retried and one failed backend refresh does not blank the map; past FEED_OFFLINE_AFTER_MS it is shown.
 */
const fetchNetworkVehicles = async (city: string, client: QueryClient, queryKey: QueryKey): Promise<VehicleCollection | null> => {
    const collection = withPositions(await apiFetch<AppVehicleCollection>(`/${city}/vehicles`, LIVE_FETCH_OPTIONS));
    if (collection?.status !== 'upstream_offline') return collection;

    const previous = client.getQueryData<VehicleCollection | null>(queryKey);
    const previousMs = previous?.last_updated ? Date.parse(previous.last_updated) : NaN;
    const isHoldingRecent = !!previous?.features.length && Date.now() - previousMs < FEED_OFFLINE_AFTER_MS;
    if (!isHoldingRecent) return collection;

    throw createAppError('Vehicle source offline', { code: AppErrorCode.UPSTREAM_ERROR, isUpstream: true });
};

/**
 * One network's fleet query, the selected city's or another network's in view: each its own, so one slow or
 * failing network never holds another. It carries no viewport, so every client of a network shares its edge-cached
 * URL. `useFleetPoll` alone polls them, all on one interval.
 */
export const networkVehiclesQueryOptions = (city: string, refreshMs: number) => queryOptions<VehicleCollection | null, AppError>({
    queryKey: queryKeys.vehicles(city),
    queryFn: ({ client, queryKey }) => fetchNetworkVehicles(city, client, queryKey),
    refetchInterval: refreshMs,
    // Refetched on focus only once a poll is overdue (back from the background), not on every click into the page.
    staleTime: Math.max(refreshMs, QUERY_TIMING_MS.LIVE_STALE),
    gcTime: QUERY_TIMING_MS.LIVE_GC,
    placeholderData: keepPreviousData,
    // The next poll is the retry: an immediate one only doubles the load on a struggling backend.
    retry: false,
});

/**
 * The same fleet query for a consumer that only reads it: it never polls nor refetches on focus, as each
 * subscriber's timer would fetch the fleet once more, out of step. `useFleetPoll` polls it.
 */
export const networkVehiclesReaderOptions = (city: string) => queryOptions<VehicleCollection | null, AppError>({
    ...networkVehiclesQueryOptions(city, 0),
    refetchInterval: false,
    refetchOnMount: false,
    refetchOnWindowFocus: false,
});

/** One city's pipeline, so the open trip's network and the selected region don't evict each other's results. */
const createPipeline = () => ({
    brand: memoizeLast(enrichVehicleRouteMetadata),
    indexTimes: memoizeLast(indexStopTimes),
    estimate: memoizeLast(estimateFleetDelays),
    addEstimates: memoizeLast(withEstimatedPatches),
    enrich: memoizeLast(enrichVehicleCollection),
    view: memoizeLast(filterVehiclesToView),
    index: memoizeLast(indexVehicles),
});
const pipelines = new Map<string, ReturnType<typeof createPipeline>>();
const pipelineOf = (city: string) => getOrCreate(pipelines, city, createPipeline);

const NO_PATCHES: PatchIndex = new Map();

/** `city`'s push patches with the app's own estimate for `fleet` added, in cities with `estimatesDelay`. */
const usePatchesFor = (city: string, fleet: VehicleCollection | null | undefined, fleetUpdatedAt: number) => {
    const { timezone, estimatesDelay } = useCityConfig(city);
    const pushByTripId = useEnrichmentStore(s => (s.city === city ? s.byTripId : NO_PATCHES));
    const byVehicleId = useEnrichmentStore(s => (s.city === city ? s.byVehicleId : NO_PATCHES));

    const stopTimes = useStopTimes(city, timezone, !!estimatesDelay, fleetUpdatedAt);
    // Estimated once per fleet poll; each push flush only merges them.
    const { indexTimes, estimate, addEstimates } = pipelineOf(city);
    const estimates = estimate(fleet, stopTimes && indexTimes(stopTimes), timezone, fleetUpdatedAt);
    const byTripId = addEstimates(estimates, pushByTripId, byVehicleId);

    return useMemo(() => ({ byTripId, byVehicleId }), [byTripId, byVehicleId]);
};

/**
 * The enrichment every live consumer applies, for a consumer that does not need the fleet itself: push
 * channel patches, plus the app's own delay estimate. `enabled: false` keeps it off the fleet poll.
 */
export const useEnrichmentPatches = (city: string, enabled = true) => {
    const { data, dataUpdatedAt } = useQuery({
        ...networkVehiclesReaderOptions(city),
        enabled: enabled && !!city,
    });
    return usePatchesFor(city, data, dataUpdatedAt);
};

/**
 * A city's live fleet (the selected city's by default) with push patches applied, as `networkVehicles`, and the part of it in the
 * current map view and filters, as `vehicles`, with the patches themselves for the fleet's other consumers.
 * One query serves the map and the stats views.
 */
export const useVehicles = (ofCity?: string) => {
    const bounds = useViewportStore(s => s.debouncedBounds);
    const routeFilter = useViewportStore(s => s.routeFilter);
    const routeTypeFilter = usePreferencesStore(s => s.routeTypeFilter);
    const selectedCity = usePreferencesStore(s => s.selectedCity);
    const city = ofCity ?? selectedCity;

    const { byShortName, byId } = useRouteMetadata(city);

    // Read only: `useFleetPoll` alone polls, so the consumers' timers never fetch the fleet out of step.
    const query = useQuery({
        ...networkVehiclesReaderOptions(city),
        enabled: !!city,
    });
    const fleet = query.data;
    const { byTripId, byVehicleId } = usePatchesFor(city, fleet, query.dataUpdatedAt);

    const { brand, enrich, view, index } = pipelineOf(city);
    const brandedVehicles = brand(fleet, byShortName, byId);
    const networkVehicles = enrich(brandedVehicles, byTripId, byVehicleId, query.dataUpdatedAt || 0);
    const screenVehicles = view(networkVehicles, bounds, routeFilter, routeTypeFilter);
    // Whole fleet, so off-screen vehicles resolve for the selection, departure boards and connections.
    const { vehicleIndex, tripIndex } = index(networkVehicles);

    return useMemo(() => ({
        vehicles: screenVehicles,
        networkVehicles,
        vehicleIndex,
        tripIndex,
        byTripId,
        byVehicleId,
        /** The fleet is still the previous `ofCity`'s, held while this one's loads. */
        isPlaceholder: query.isPlaceholderData,
        isFetching: query.isFetching,
        isError: query.isError,
        error: query.error,
        dataUpdatedAt: query.dataUpdatedAt
    }), [screenVehicles, networkVehicles, vehicleIndex, tripIndex, byTripId, byVehicleId, query.isPlaceholderData, query.isFetching, query.isError, query.error, query.dataUpdatedAt]);
};
