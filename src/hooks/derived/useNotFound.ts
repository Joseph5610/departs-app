import { useQuery } from '@tanstack/react-query';
import { useRouteParams } from '@/hooks/useRouteParams';
import { usePreferencesStore } from '@/state/preferencesStore';
import { useOpenedCity } from '@/hooks/useOpenedCity';
import { departuresQueryOptions } from '@/hooks/data/useDepartures';
import { useResolvedStop } from '@/hooks/data/useStops';
import { useVehicleDetail } from '@/hooks/data/useVehicleDetail';

/** What the URL names when the backend does not know it, or null; read from the queries the open panel runs anyway. */
export const useNotFound = (): 'stop' | 'trip' | null => {
    const { tripId, stopId } = useRouteParams();
    const city = useOpenedCity();
    const refreshMs = usePreferencesStore(s => s.refreshIntervalS) * 1000;
    const departuresId = useResolvedStop(city, stopId)?.departuresId ?? null;
    const trip = useVehicleDetail();
    const stop = useQuery({ ...departuresQueryOptions(city, departuresId, refreshMs), refetchInterval: false, notifyOnChangeProps: ['error'] });

    if (tripId) return trip.error?.status === 404 && !trip.data ? 'trip' : null;
    return stopId && stop.error?.status === 404 ? 'stop' : null;
};
