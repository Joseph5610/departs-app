import type { VehicleDetail } from '@/types';
import { useVehicles } from '@/hooks/data/useVehicles';
import { useTripDetail } from '@/hooks/data/useVehicleDetail';
import { useRouteMetadata } from '@/hooks/data/useRouteMetadata';
import { useFleetLookup } from '@/hooks/data/useVehicleMetadata';
import { getOrCreate, memoizeLast } from '@/lib/memoize';
import { mergeSelectedVehicle } from '@/domain/vehicles';

/** One city's merge, so the open trip and the other network's report of it don't evict each other's results. */
const merges = new Map<string, typeof mergeSelectedVehicle>();
const createMerge = () => memoizeLast(mergeSelectedVehicle);

/** One network's report of a trip: the IDs, its live stream and detail API merged by `mergeSelectedVehicle`; null without a trip. `isRefreshed: false` reads the detail once. */
export const useTripVehicle = (city: string, tripId: string | null, vehicleId: string | null, isRefreshed = true): VehicleDetail | null => {
    const { vehicleIndex, tripIndex, byTripId, byVehicleId, dataUpdatedAt: vehiclesUpdatedAt } = useVehicles(city);
    const { data: detail, dataUpdatedAt: detailUpdatedAt } = useTripDetail(city, tripId, vehicleId, isRefreshed);

    const { byShortName, byId } = useRouteMetadata(city);
    const metadata = useFleetLookup(city)?.(vehicleId ?? detail?.vehicle_id);

    if (!tripId) return null;
    return getOrCreate(merges, city, createMerge)(tripId, vehicleId, vehicleIndex, tripIndex, detail, byTripId, byVehicleId, byShortName, byId, metadata, vehiclesUpdatedAt, detailUpdatedAt);
};
