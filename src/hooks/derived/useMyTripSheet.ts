import { useMemo } from 'react';
import { MY_TRIP_CONFIG } from '@/config/transit';
import { boardingChoices, boardingSequence, exitChoices, isLeadPossible, walkLeadMinutes } from '@/domain/rides';
import { departureStopIds, getStopDistanceInfo } from '@/domain/stops';
import { lastStopOf } from '@/domain/vehicles';
import { useCityConfig } from '@/hooks/data/useCities';
import { useStops } from '@/hooks/data/useStops';
import { useTripDetail } from '@/hooks/data/useVehicleDetail';
import { useNowEvery } from '@/hooks/useNow';
import { useGeolocationStore } from '@/state/geolocationStore';
import { useRideStore } from '@/state/rideStore';
import type { MyTripTarget } from '@/types';
import { hasLiveDelay, liveStopSequence } from '@shared/rides';

/**
 * What the My trip sheet offers for a trip: the stops ahead to board at (each with the alert leads left and a lead
 * from the user's walk there), the one the sheet was opened at, the exits, the trip's last stop, and the user's trip
 * on it if they already take it.
 */
export const useMyTripSheet = (target: MyTripTarget) => {
    const { data: detail, isLoading } = useTripDetail(target.city, target.tripId, target.vehicleId);
    const { model } = useStops(target.city);
    const { timezone } = useCityConfig(target.city);
    const now = useNowEvery(MY_TRIP_CONFIG.CLOCK_MS);
    const userLocation = useGeolocationStore(s => s.userLocation);
    const accuracyM = useGeolocationStore(s => s.accuracyM);
    const existing = useRideStore(s => s.trips.find(trip => trip.tripId === target.tripId) ?? null);

    const current = liveStopSequence(detail);
    const stops = detail?.stop_times?.features;
    const delay = detail && !hasLiveDelay(detail) ? 0 : detail?.delay;
    const boardings = useMemo(() => (stops ? boardingChoices(stops, current, delay, now, timezone) : []).map(choice => {
        const walk = walkLeadMinutes(getStopDistanceInfo(userLocation, choice.coordinates, accuracyM));
        return { ...choice, walkLead: walk !== null && isLeadPossible(choice.scheduledMs, choice.delaySecs, walk, now) ? walk : null };
    }), [stops, current, delay, now, timezone, userLocation, accuracyM]);
    const openedAt = useMemo(() => {
        if (!stops || !target.stopId) return null;
        return boardingSequence(stops, departureStopIds(model, target.stopId), current);
    }, [stops, target.stopId, model, current]);
    const exits = useMemo(() => (stops ? exitChoices(stops, current ?? 0, delay) : []), [stops, current, delay]);
    const last = stops ? lastStopOf(stops) : null;

    return {
        detail,
        isLoading,
        boardings,
        openedAt,
        exits,
        isRunning: current !== null,
        lastStop: last ? { sequence: Number(last.properties.stop_sequence), stopName: last.properties.stop_name } : null,
        existing,
    };
};
