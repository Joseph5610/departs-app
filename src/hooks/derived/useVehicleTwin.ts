import { useOverlayNetworks } from '@/hooks/data/useOverlayNetworks';
import { useRouteParams } from '@/hooks/useRouteParams';
import { useSelectionStore } from '@/state/selectionStore';
import { useNetworksInView } from './useNetworksInView';
import { useSelectedVehicle } from './useSelectedVehicle';
import { twinVehicleOf } from '@/domain/vehicles';
import { SHARED_GROUND } from '@/config/map';
import { memoizeLast } from '@/lib/memoize';
import type { TripTwin, VehicleCollection, VehicleDetail } from '@/types';

const twinOnMap = memoizeLast((vehicle: VehicleDetail | null, overlay: VehicleCollection | null | undefined): TripTwin | null => {
    if (!vehicle) return null;
    const twin = twinVehicleOf(vehicle, vehicle.geometry?.coordinates, overlay, SHARED_GROUND.TWIN_VEHICLE);
    const city = twin?.properties.city_slug;
    return twin && city && twin.properties.gtfs_trip_id
        ? { city, tripId: twin.properties.gtfs_trip_id, vehicleId: twin.properties.vehicle_id ?? null }
        : null;
});

/**
 * The same trip as reported by another network (PID and DÚK both report the lines between them): its vehicle
 * on the map, else the trip the board it was opened from paired it with.
 */
export const useVehicleTwin = (): TripTwin | null => {
    const vehicle = useSelectedVehicle();
    const networks = useNetworksInView();
    const { tripId } = useRouteParams();
    const fromBoard = useSelectionStore(s => s.tripTwin);
    return twinOnMap(vehicle, useOverlayNetworks(networks).vehicles)
        ?? (fromBoard && fromBoard.tripId === tripId ? fromBoard.twin : null);
};
