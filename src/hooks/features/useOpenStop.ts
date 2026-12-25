import { useCallback } from 'react';
import { useOpenedCity } from '@/hooks/useOpenedCity';
import { useMapMetadataStore } from '@/state/mapMetadataStore';
import { useSelectionStore } from '@/state/selectionStore';
import { navigate } from '@/lib/history';
import { paths } from '@/lib/routes';
import { MAP_CAMERA } from '@/config/map';

interface OpenStopOptions {
    /** Flies the map to the stop first. */
    pos?: [number, number];
    /** The stop's network, when it is not the open stop's. */
    city?: string;
    /** Opens the board filtered to this line. */
    line?: string;
}

/** Opens a stop's board, by default in the network of the stop already open, else the selected region's. */
export const useOpenStop = () => {
    const openedCity = useOpenedCity();
    const flyTo = useMapMetadataStore(s => s.actions.flyTo);
    const { presetLineFilter } = useSelectionStore(s => s.actions);
    return useCallback((stopId: string, { pos, city, line }: OpenStopOptions = {}) => {
        if (pos) flyTo({ center: pos, zoom: MAP_CAMERA.STOP_SELECT_ZOOM, duration: MAP_CAMERA.FLY_MS });
        if (line) presetLineFilter(line);
        navigate(paths.stop(city ?? openedCity, stopId));
    }, [openedCity, flyTo, presetLineFilter]);
};
