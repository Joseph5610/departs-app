import { useCallback } from 'react';
import { navigate } from '@/lib/history';
import { paths } from '@/lib/routes';
import { usePreferencesStore } from '@/state/preferencesStore';
import type { DepartureClickHandler } from '@/types';

/** Opens a tapped departure's trip in `city`, the selected one by default. */
export const useOpenTrip = (city?: string): DepartureClickHandler => {
    const selectedCity = usePreferencesStore(s => s.selectedCity);
    const tripCity = city ?? selectedCity;
    return useCallback((tripId, vehicleId) => navigate(paths.trip(tripCity, tripId, vehicleId)), [tripCity]);
};
