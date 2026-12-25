import { useOverlayVehicles } from '@/hooks/data/useOverlayNetworks';
import { useVehicles } from '@/hooks/data/useVehicles';
import { useRouteParams } from '@/hooks/useRouteParams';
import { useOpenedCity } from '@/hooks/useOpenedCity';
import { usePreferencesStore } from '@/state/preferencesStore';
import { useSelectionStore } from '@/state/selectionStore';
import { useSelectedVehicle } from './useSelectedVehicle';
import { twinVehicleOf } from '@/domain/vehicles';
import { vehiclesOfOthers } from '@/domain/cities';
import { SHARED_GROUND } from '@/config/map';
import { memoizeLast } from '@/lib/memoize';
import type { TripTwin, VehicleCollection, VehicleDetail } from '@/types';

const otherNetworks = memoizeLast(vehiclesOfOthers);
const twinOnMap = memoizeLast((vehicle: VehicleDetail | null, others: VehicleCollection | null | undefined): TripTwin | null => {
    if (!vehicle) return null;
    const twin = twinVehicleOf(vehicle, vehicle.geometry?.coordinates, others, SHARED_GROUND.TWIN_VEHICLE);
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
    const { tripId } = useRouteParams();
    const fromBoard = useSelectionStore(s => s.tripTwin);
    const openedCity = useOpenedCity();
    const selectedCity = usePreferencesStore(s => s.selectedCity);
    const { vehicles } = useVehicles();
    return twinOnMap(vehicle, otherNetworks(openedCity, selectedCity, vehicles, useOverlayVehicles()))
        ?? (fromBoard && fromBoard.tripId === tripId ? fromBoard.twin : null);
};
