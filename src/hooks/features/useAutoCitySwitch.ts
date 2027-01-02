import { useEffect, useRef } from 'react';
import { useCityConfig, useVisibleCities } from '@/hooks/data/useCities';
import { usePreferencesStore } from '@/state/preferencesStore';
import { useMapMetadataStore } from '@/state/mapMetadataStore';
import { matchRoutePath } from '@/lib/routes';
import { cityOverviewCamera } from '@/lib/map/view';
import { nearestCityCentreIn, pickCity, stopsInBox } from '@/domain/cities';
import { boxesOverlap, type Box } from '@/lib/geo';
import { useNetworkCoverage } from '@/hooks/data/useNetworkCoverage';
import { switchRegion } from './switchRegion';

const viewBox = (map: { getBounds(): { getWest(): number; getSouth(): number; getEast(): number; getNorth(): number } }): Box => {
    const b = map.getBounds();
    return [b.getWest(), b.getSouth(), b.getEast(), b.getNorth()];
};

/**
 * 1. Quietly switches the active city in preferencesStore when the selected network has (almost) no
 *    stops left in view and another has; where networks share ground, the selected one stays. It does so
 *    after the user's pan and a flight to a searched place, never after opening a stop or trip.
 * 2. Automatically flies the map to the selected city's center if the selectedCity 
 *    changes (e.g. via URL) and the map is currently outside its bounds.
 */
export const useAutoCitySwitch = () => {
    const cities = useVisibleCities();
    const coverages = useNetworkCoverage();
    const cityConfig = useCityConfig();
    
    const mapRef = useMapMetadataStore(s => s.mapRef);
    const mapLoaded = useMapMetadataStore(s => s.mapLoaded);

    useEffect(() => {
        if (!mapLoaded || !mapRef.current || cities.length === 0) {
            return;
        }

        const map = mapRef.current.getMap();

        const handleMoveEnd = (e: { originalEvent?: Event; movesRegion?: boolean }) => {
            if (!e.originalEvent && !e.movesRegion) {
                return;
            }
            
            // An open vehicle, stop or point of sale belongs to its city; switching would lose it.
            const { tripId, stopId, posId } = matchRoutePath(window.location.pathname);
            if (tripId || stopId || posId) return;

            const center = map.getCenter();
            const currentSelectedCity = usePreferencesStore.getState().selectedCity;

            const box = viewBox(map);
            const newCity = pickCity(cities, coverages, box, currentSelectedCity) ?? nearestCityCentreIn(cities, box, [center.lng, center.lat]);

            if (newCity && newCity.slug !== currentSelectedCity) {
                switchRegion(newCity.slug, 'stay');
            }
        };

        map.on('moveend', handleMoveEnd);

        return () => {
            map.off('moveend', handleMoveEnd);
        };
    }, [mapLoaded, mapRef, cities, coverages]);

    // State -> map sync: fly to a city selected elsewhere (a link, the switcher) when the map shows none of it.
    const coveragesRef = useRef(coverages);
    useEffect(() => {
        coveragesRef.current = coverages;
    }, [coverages]);
    const citySlug = cityConfig.slug;
    const cityRef = useRef(cityConfig);
    useEffect(() => {
        cityRef.current = cityConfig;
    }, [cityConfig]);

    useEffect(() => {
        if (!mapLoaded || !mapRef.current) return;
        const map = mapRef.current.getMap();
        const city = cityRef.current;
        const coverage = coveragesRef.current.get(citySlug);
        const hasStopsInView = coverage ? stopsInBox(coverage, viewBox(map)) > 0 : boxesOverlap(city.bounds, viewBox(map));
        // Already showing the city, or its centre: the user got there themselves.
        if (!hasStopsInView && !map.getBounds().contains(city.center)) {
            map.flyTo(cityOverviewCamera(city.center));
        }
    }, [citySlug, mapLoaded, mapRef]);
};
