import { memoizeLast } from '@/lib/memoize';
import { joinTrips } from '@/domain/vehicles';
import { useTwinReport } from './useVehicleTwin';

const join = memoizeLast(joinTrips);

/** The vehicle panel's single object: the route's trip in its own network, joined with what another network that lists it too knows of it. */
export const useSelectedVehicle = () => {
    const { own, twin, twinVehicle } = useTwinReport();
    return join(own, twin?.city, twinVehicle);
};
