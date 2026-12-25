import { queryOptions, useQueries, useQuery, skipToken } from '@tanstack/react-query';
import type { Departure, AppError, VehicleFeature } from '@/types';
import type { PatchIndex } from '@/domain/realtime';
import { usePreferencesStore } from '@/state/preferencesStore';
import { LIVE_FETCH_OPTIONS } from '@/config/data';
import { DEPARTURES_CONFIG } from '@/config/transit';
import { apiFetch } from '@/lib/apiClient';
import { enrichLiveDepartures, sortByExpectedTime, withDelayDeltas } from '@/domain/departures';
import { memoizeLast } from '@/lib/memoize';
import { useVehicles } from './useVehicles';
import { useRouteMetadata } from './useRouteMetadata';
import { useResolvedStop } from './useStops';
import { useFleetLookup } from './useVehicleMetadata';
import { queryKeys } from '@/lib/queryKeys';

export interface DeparturesResponse {
    departures: Departure[];
}

/** Departures of one or more stops; `stopId` repeats per stop. `perLine` cuts each line and direction to its next few. */
export const fetchDepartures = (city: string, stopIds: string[], signal?: AbortSignal, perLine?: number): Promise<DeparturesResponse> => {
    const params = new URLSearchParams();
    for (const id of stopIds) params.append('stopId', id);
    if (perLine) params.set('perLine', String(perLine));
    return apiFetch<DeparturesResponse>(`/${city}/departures?${params.toString()}`, { ...LIVE_FETCH_OPTIONS, signal });
};

/**
 * Fetched departures of `city` run through the live pipeline against the current fleet, push patches, route
 * branding and fleet register. `enrich` must be a module-level `memoizeLast` owned by the caller.
 */
export const useLiveDepartures = (city: string, departures: Departure[], dataUpdatedAt: number, enrich: typeof enrichLiveDepartures): Departure[] => {
    const { tripIndex, byTripId, byVehicleId } = useVehicles(city);
    const { byShortName, byId } = useRouteMetadata(city);
    const fleet = useFleetLookup(city);
    return enrich(departures, tripIndex, byTripId, byVehicleId, byShortName, byId, dataUpdatedAt, fleet);
};

/** A stop's departures in `city`, polled every `refreshMs`, each carrying how its delay changed since the last poll. */
export const departuresQueryOptions = (city: string, departuresId: string | null, refreshMs: number) => queryOptions<DeparturesResponse | null, AppError>({
    queryKey: queryKeys.departures(city, departuresId),
    queryFn: async ({ client, queryKey, signal }) => {
        if (!departuresId || !city) {
            return null;
        }
        const data = await fetchDepartures(city, [departuresId], signal);
        if (!data?.departures) return data;
        const previous = client.getQueryState<DeparturesResponse | null>(queryKey);
        const isRecent = !!previous && Date.now() - previous.dataUpdatedAt <= refreshMs * DEPARTURES_CONFIG.DELAY_DELTA_MAX_AGE_REFRESHES;
        return { ...data, departures: withDelayDeltas(data.departures, isRecent ? previous.data?.departures : undefined, previous?.dataUpdatedAt ?? Date.now()) };
    },
    enabled: !!departuresId,
    refetchInterval: refreshMs,
    staleTime: refreshMs,
    retry: false,
});

const enrichNetworkDepartures = memoizeLast(enrichLiveDepartures);
const NO_TRIPS = new Map<string, VehicleFeature>();
const NO_PATCHES: PatchIndex = new Map();

const joinLists = memoizeLast((...lists: Departure[][]): Departure[] => (lists.length === 1 ? lists[0]! : lists.flat()));

/**
 * A neighbouring network's departures at the place of the selected stop (`city`, its `departuresIds`), branded
 * from that network's routes. Its vehicles and push patches are not followed: the departures carry its own delays.
 */
export const useNetworkDepartures = (city: string | null, departuresIds: readonly string[]): { departures: Departure[]; isLoading: boolean } => {
    const refreshMs = usePreferencesStore(s => s.refreshIntervalS) * 1000;
    const queries = useQueries({ queries: city ? departuresIds.map(id => departuresQueryOptions(city, id, refreshMs)) : [] });
    const { byShortName, byId } = useRouteMetadata(city);
    const updatedAt = Math.max(0, ...queries.map(query => query.dataUpdatedAt));
    const departures = enrichNetworkDepartures(joinLists(...queries.map(query => query.data?.departures ?? NO_DEPARTURES)), NO_TRIPS, NO_PATCHES, NO_PATCHES, byShortName, byId, updatedAt);
    return { departures, isLoading: queries.some(query => query.isLoading) };
};
const enrichBoardDepartures = memoizeLast(enrichLiveDepartures);
const sortByTime = memoizeLast(sortByExpectedTime);

/** One stop's live departures in time order, for the full-screen board. */
export const useBoardDepartures = (stopId: string) => {
    const selectedCity = usePreferencesStore(s => s.selectedCity);
    const refreshMs = usePreferencesStore(s => s.refreshIntervalS) * 1000;
    const departuresId = useResolvedStop(selectedCity, stopId || null)?.departuresId ?? null;
    const query = useQuery<DeparturesResponse, AppError>({
        queryKey: queryKeys.boardDepartures(selectedCity, departuresId ?? ''),
        queryFn: departuresId && selectedCity ? ({ signal }) => fetchDepartures(selectedCity, [departuresId], signal) : skipToken,
        refetchInterval: refreshMs,
        staleTime: refreshMs,
        retry: false,
    });
    const live = useLiveDepartures(selectedCity, query.data?.departures ?? NO_DEPARTURES, query.dataUpdatedAt || 0, enrichBoardDepartures);
    return { departures: sortByTime(live), isLoading: query.isLoading, isError: query.isError };
};

const NO_DEPARTURES: Departure[] = [];
