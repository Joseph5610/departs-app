import { useMemo } from 'react';
import type { AppError } from '@/types';
import { useQuery, skipToken } from '@tanstack/react-query';
import type { VehicleDetail } from '@/types';
import { useRouteParams } from '@/hooks/useRouteParams';
import { useIsFleetPolled, useOpenedCity } from '@/hooks/useOpenedCity';
import { usePreferencesStore } from '@/state/preferencesStore';
import { LIVE_FETCH_OPTIONS, QUERY_TIMING_MS } from '@/config/data';
import { apiFetch } from '@/lib/apiClient';
import { enrichVehicleDetailRouteMetadata } from '@/domain/vehicles';
import { useRouteMetadata } from './useRouteMetadata';
import { networkVehiclesReaderOptions } from './useVehicles';
import { queryKeys } from '@/lib/queryKeys';

const fetchVehicleDetail = async (city: string, vehicleId: string | null, tripId: string): Promise<VehicleDetail> => {
    const params = new URLSearchParams({ tripId });
    if (vehicleId) params.set('vehicleId', vehicleId);
    return apiFetch<VehicleDetail>(`/${city}/vehicle-detail?${params.toString()}`, LIVE_FETCH_OPTIONS);
};

/** A trip's detail, re-read with every fleet refresh of its city unless `isRefreshed` is false; also used for a ride while another page is open. */
export const useTripDetail = (city: string, tripId: string | null, vehicleId: string | null, isRefreshed = true) => {
    const refreshMs = usePreferencesStore(s => s.refreshIntervalS) * 1000;
    const isFleetPolled = useIsFleetPolled(city);
    const { byShortName, byId } = useRouteMetadata(city || null);
    const { dataUpdatedAt: fleetUpdatedAt, isError: isFleetFailing } = useQuery({
        ...networkVehiclesReaderOptions(city),
        enabled: isFleetPolled,
        notifyOnChangeProps: ['dataUpdatedAt', 'isError'],
    });

    // Keyed by the map's fleet refresh, so the detail is re-read with every map update and never shown from an older one.
    const query = useQuery<Awaited<ReturnType<typeof fetchVehicleDetail>>, AppError>({
        queryKey: queryKeys.vehicleDetail(city, vehicleId, tripId, isRefreshed ? fleetUpdatedAt : 0),
        queryFn: tripId && city ? () => fetchVehicleDetail(city, vehicleId, tripId) : skipToken,
        // The refresh of a polled fleet, in the key, re-reads the detail; another city's trip, or one while that fleet fails, polls by itself.
        staleTime: refreshMs,
        // A report read only once is asked for again until it arrives, or the network says it has no such trip.
        refetchInterval: ({ state }) => {
            const isDue = isRefreshed ? !isFleetPolled || isFleetFailing : !!state.error && state.error.status !== 404;
            return isDue ? refreshMs : false;
        },
        gcTime: QUERY_TIMING_MS.LIVE_GC,
        // Only the same trip's previous detail bridges a refresh, including the moment a planned trip gains its vehicle.
        placeholderData: (previous, previousQuery) =>
            previousQuery?.queryKey[3] === tripId && (previousQuery?.queryKey[2] === vehicleId || previousQuery?.queryKey[2] === null) ? previous : undefined,
        retry: false,
    });

    const data = useMemo(
        () => (query.data ? enrichVehicleDetailRouteMetadata(query.data, byShortName, byId) : query.data),
        [query.data, byShortName, byId]
    );

    return { ...query, data };
};

/** The detail of the trip in the URL. */
export const useVehicleDetail = () => {
    const { tripId, vehicleId } = useRouteParams();
    return useTripDetail(useOpenedCity(), tripId, vehicleId);
};
