import { useRouteParams } from '@/hooks/useRouteParams';
import { useOpenedCity } from '@/hooks/useOpenedCity';
import { useVehicles } from '@/hooks/data/useVehicles';
import { useVehicleDetail } from '@/hooks/data/useVehicleDetail';
import { useRouteMetadata } from '@/hooks/data/useRouteMetadata';
import { useFleetLookup } from '@/hooks/data/useVehicleMetadata';
import { memoizeLast } from '@/lib/memoize';
import { mergeSelectedVehicle as mergeVehicleSources } from '@/domain/vehicles';

const mergeSelectedVehicle = memoizeLast(mergeVehicleSources);

/** The vehicle panel's single object: the route's IDs, live stream and detail API merged by `mergeSelectedVehicle`. */
export const useSelectedVehicle = () => {
    const { tripId, vehicleId } = useRouteParams();
    const city = useOpenedCity();

    const { vehicleIndex, tripIndex, byTripId, byVehicleId, dataUpdatedAt: vehiclesUpdatedAt } = useVehicles(city);
    const { data: vehicleDetail, dataUpdatedAt: detailUpdatedAt } = useVehicleDetail();

    const { byShortName, byId } = useRouteMetadata(city);
    const metadata = useFleetLookup(city)?.(vehicleId ?? vehicleDetail?.vehicle_id);

    return mergeSelectedVehicle(tripId, vehicleId, vehicleIndex, tripIndex, vehicleDetail, byTripId, byVehicleId, byShortName, byId, metadata, vehiclesUpdatedAt, detailUpdatedAt);
};
