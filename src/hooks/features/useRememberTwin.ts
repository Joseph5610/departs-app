import { useEffect } from 'react';
import type { VehicleDetail } from '@/types';
import { canTellApart } from '@/domain/vehicles';
import { useSelectionStore } from '@/state/selectionStore';
import { useTwinReport } from '@/hooks/derived/useVehicleTwin';

/**
 * Keeps what the timetables said of the other network's trip tried for the open `vehicle`: a confirmed one stays joined while
 * the two reports drift apart, a refuted one makes room for the next nearest.
 */
export const useRememberTwin = (vehicle: VehicleDetail | null) => {
    const { setTripTwin, refuteTwin } = useSelectionStore(s => s.actions);
    const { own, twin, twinVehicle } = useTwinReport();
    const ownTripId = own?.gtfs_trip_id;
    const { city, tripId, vehicleId = null } = vehicle?.joined ?? {};
    useEffect(() => {
        if (ownTripId && city && tripId) setTripTwin(ownTripId, { city, tripId, vehicleId });
    }, [ownTripId, city, tripId, vehicleId, setTripTwin]);

    const refutedTripId = twin && !tripId && canTellApart(own, twinVehicle) ? twin.tripId : null;
    useEffect(() => {
        if (ownTripId && refutedTripId) refuteTwin(ownTripId, refutedTripId);
    }, [ownTripId, refutedTripId, refuteTwin]);
};
