import { useEffect } from 'react';
import { useVisibleCities } from '@/hooks/data/useCities';
import { usePreferencesStore } from '@/state/preferencesStore';
import { useMapMetadataStore } from '@/state/mapMetadataStore';
import { matchRoutePath } from '@/lib/routes';
import { nearestCityCentreIn, pickCity } from '@/domain/cities';
import type { Box } from '@/lib/geo';
import { useNetworkCoverage } from '@/hooks/data/useNetworkCoverage';
import { switchRegion } from './switchRegion';

/**
 * Quietly switches the region when the selected network has (almost) no stops left in view and another has; where
 * networks share ground, the selected one stays. It does so after the user's pan and a flight to a searched place,
 * never after opening a stop or trip.
 */
export const useAutoCitySwitch = () => {
    const cities = useVisibleCities();
    const coverages = useNetworkCoverage();
    const mapRef = useMapMetadataStore(s => s.mapRef);
    const mapLoaded = useMapMetadataStore(s => s.mapLoaded);

    useEffect(() => {
        const map = mapRef.current?.getMap();
        if (!mapLoaded || !map) return;

        const handleMoveEnd = (e: { originalEvent?: Event; movesRegion?: boolean }) => {
            if (!e.originalEvent && !e.movesRegion) return;

            // An open vehicle, stop or point of sale belongs to its city; switching would lose it.
            const { tripId, stopId, posId } = matchRoutePath(window.location.pathname);
            if (tripId || stopId || posId) return;

            const { lng, lat } = map.getCenter();
            const bounds = map.getBounds();
            const box: Box = [bounds.getWest(), bounds.getSouth(), bounds.getEast(), bounds.getNorth()];
            const city = pickCity(cities, coverages, box, usePreferencesStore.getState().selectedCity) ?? nearestCityCentreIn(cities, box, [lng, lat]);
            if (city) switchRegion(city.slug, 'stay');
        };

        map.on('moveend', handleMoveEnd);
        return () => {
            map.off('moveend', handleMoveEnd);
        };
    }, [mapLoaded, mapRef, cities, coverages]);
};
