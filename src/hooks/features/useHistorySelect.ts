import { useCallback } from 'react';
import { navigate } from '@/lib/history';
import { paths } from '@/lib/routes';
import { rememberPlace } from '@/hooks/data/useGeocoding';
import { usePreferencesStore } from '@/state/preferencesStore';
import { useViewportStore } from '@/state/viewportStore';
import { useMapMetadataStore } from '@/state/mapMetadataStore';
import type { ShownHistoryItem } from '@/types';

/**
 * Opens a recent search again: a stop or point of sale, a line filter or a place.
 * Returns the text the search box should keep, the place name for a place and empty otherwise.
 */
export const useHistorySelect = () => {
    const selectedCity = usePreferencesStore(s => s.selectedCity);
    const { addToHistory, setSelectedCity } = usePreferencesStore(s => s.actions);
    const { setRouteFilter, setSelectedPlaceId } = useViewportStore(s => s.actions);
    const flyToPoint = useMapMetadataStore(s => s.actions.flyToPoint);

    return useCallback((item: ShownHistoryItem): string => {
        const targetCity = item.city_slug || selectedCity;

        if (item.type === 'place') {
            navigate(paths.city(selectedCity));
            flyToPoint(item.coordinates, { movesRegion: true });
            rememberPlace({ id: item.place_id, name: item.name, subtitle: item.subtitle || '', coordinates: item.coordinates });
            setSelectedPlaceId(item.place_id);
            return item.name;
        }
        if (item.type === 'line') {
            setRouteFilter(item.lines);
        } else if (item.type === 'stop') {
            // A stop of another city is flown to by its own board once that city's stops load.
            if (item.stop) flyToPoint(item.stop.pos);
            navigate(paths.stop(targetCity, item.stop?.id ?? item.stop_id));
        } else {
            // A point of sale is a page of its own region, which the URL follows.
            setSelectedCity(targetCity);
            flyToPoint(item.coordinates);
            navigate(paths.pos(targetCity, item.pos_id));
        }
        const { stop: _shown, ...stored } = item;
        addToHistory(stored);
        return '';
    }, [selectedCity, addToHistory, setSelectedCity, setRouteFilter, setSelectedPlaceId, flyToPoint]);
};
