import { useCallback } from 'react';
import { navigate } from '@/lib/history';
import { matchRoutePath, paths } from '@/lib/routes';
import { useSelectionStore } from '@/state/selectionStore';

/** Opens and follows a vehicle picked by itself (map, search, fleet list), so its trip has no stop it was opened from. */
export const useOpenVehicle = () => {
    const { setIsFollowing, setBoardingStop, setOpenedLine } = useSelectionStore(s => s.actions);
    return useCallback((city: string, tripId: string, vehicleId?: string | null) => {
        // Tapping the vehicle whose trip is already open must keep the stop it was opened from.
        if (matchRoutePath(window.location.pathname).tripId !== tripId) {
            // Another trip's are kept: Back returns to it.
            const { boardingStop, openedLine } = useSelectionStore.getState();
            if (boardingStop?.tripId === tripId) setBoardingStop(tripId, null);
            if (openedLine?.tripId === tripId) setOpenedLine(null);
        }
        setIsFollowing(true);
        navigate(paths.trip(city, tripId, vehicleId));
    }, [setIsFollowing, setBoardingStop, setOpenedLine]);
};
