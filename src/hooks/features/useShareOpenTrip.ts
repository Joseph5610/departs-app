import { exitArrival } from '@/domain/rides';
import { useShareTrip } from '@/hooks/features/useShare';
import { useRideStore } from '@/state/rideStore';
import type { VehicleDetail } from '@/types';

/** Shares the open trip, with the user's exit when they take it to a stop of their own. */
export const useShareOpenTrip = (vehicle: VehicleDetail | null | undefined) => {
    const shareTrip = useShareTrip();
    const tripId = vehicle?.gtfs_trip_id;
    const myTrip = useRideStore(s => (tripId ? s.trips.find(trip => trip.tripId === tripId) : undefined));

    return () => {
        if (!tripId) return;
        // A trip ridden to its end has no exit of the user's to share.
        const exit = myTrip && !myTrip.toEnd ? exitArrival(vehicle.stop_times?.features ?? [], myTrip.exitSequence, vehicle.delay) : null;
        void shareTrip({
            tripId,
            vehicleId: vehicle.vehicle_id,
            line: String(vehicle.route_short_name ?? ''),
            headsign: vehicle.trip_headsign ?? '',
            delaySeconds: vehicle.delay,
            ride: exit && myTrip ? { exitSequence: myTrip.exitSequence, stopName: exit.stopName, time: exit.time } : undefined,
        });
    };
};
