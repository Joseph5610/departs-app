import { useMemo } from 'react';
import { useOverlayFleets } from '@/hooks/data/useOverlayNetworks';
import { useVehicles } from '@/hooks/data/useVehicles';
import { useRouteParams } from '@/hooks/useRouteParams';
import { useOpenedCity } from '@/hooks/useOpenedCity';
import { usePreferencesStore } from '@/state/preferencesStore';
import { useSelectionStore } from '@/state/selectionStore';
import { isTracked, replacedTwinTripId, twinCandidates, type TwinCandidate } from '@/domain/vehicles';
import { SHARED_GROUND } from '@/config/map';
import type { TripTwin, VehicleDetail } from '@/types';
import { useTripVehicle } from './useTripVehicle';

const { radiusM, maxTried } = SHARED_GROUND.TWIN_VEHICLE;
const NONE: readonly string[] = [];

/** The other networks' trips the timetable has shown not to be the open one. */
const useRefutedTwins = (): readonly string[] => {
    const { tripId } = useRouteParams();
    return useSelectionStore(s => (s.refutedTwins?.tripId === tripId ? s.refutedTwins.twinTripIds : NONE));
};

/** Another network's nearest vehicle of the open `vehicle`'s line that the timetable has not refuted. */
const useNearestTwin = (vehicle: VehicleDetail | null): TwinCandidate | null => {
    const openedCity = useOpenedCity();
    const selectedCity = usePreferencesStore(s => s.selectedCity);
    const { networkVehicles } = useVehicles();
    const overlay = useOverlayFleets();
    const refuted = useRefutedTwins();
    return useMemo(() => {
        if (!vehicle) return null;
        const fleets = [...(networkVehicles ? [{ city: selectedCity, vehicles: networkVehicles }] : []), ...overlay].filter(({ city }) => city !== openedCity);
        return twinCandidates(vehicle, vehicle.geometry?.coordinates, fleets, maxTried).find(twin => !refuted.includes(twin.tripId)) ?? null;
    }, [vehicle, networkVehicles, overlay, selectedCity, openedCity, refuted]);
};

/**
 * The open trip in its own network, the trip another network may report it as (PID and DÚK both report the lines between
 * them) and that trip's report: the one the board it was opened from paired it with, else its nearest vehicles of the line,
 * one after another until `joinTrips` finds the timetables agree (`useRememberTwin`).
 */
export const useTwinReport = (): { own: VehicleDetail | null; twin: TripTwin | null; twinVehicle: VehicleDetail | null } => {
    const { tripId, vehicleId } = useRouteParams();
    const city = useOpenedCity();
    const own = useTripVehicle(city, tripId, vehicleId);
    const known = useSelectionStore(s => (s.tripTwin?.tripId === tripId ? s.tripTwin?.twin : null)) ?? null;
    const refuted = useRefutedTwins();
    const nearest = useNearestTwin(own);
    const twin = known && !refuted.includes(known.tripId) ? known : nearest;
    // Read again only while something live is taken from it.
    const isRefreshed = !isTracked(own) || own?.delay == null;
    const twinVehicle = useTripVehicle(twin?.city ?? city, twin?.tripId ?? null, twin?.vehicleId ?? null, isRefreshed);
    return { own, twin, twinVehicle };
};

/** The other network's report of the open trip, whose vehicle the map leaves out: the joined one, else the one near enough to be it. */
export const useReplacedTwinTripId = (vehicle: VehicleDetail | null): string | undefined => {
    const nearest = useNearestTwin(vehicle);
    return replacedTwinTripId(vehicle, nearest && nearest.distanceM <= radiusM ? nearest : null);
};
