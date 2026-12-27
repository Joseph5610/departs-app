import { useEffect, useState } from 'react';
import { activeIndoorStation } from '@/domain/indoor';
import type { Box } from '@/domain/cities';
import { useIndoorIndex } from '@/hooks/data/useIndoorIndex';
import { useMapMetadataStore } from '@/state/mapMetadataStore';
import { usePreferencesStore } from '@/state/preferencesStore';
import { useViewportStore } from '@/state/viewportStore';
import { INDOOR_MAP } from '@/config/map';

/**
 * Keeps the station whose floor plan is shown in the viewport store, chosen again when the map stops moving.
 * Mounted once (`IndoorLayer`): the choice depends on the one before, so every reader must share it.
 */
export const useIndoorView = (): void => {
    const mapRef = useMapMetadataStore(s => s.mapRef);
    const mapLoaded = useMapMetadataStore(s => s.mapLoaded);
    const setIndoorView = useViewportStore(s => s.actions.setIndoorView);
    /** The visible box, null zoomed out too far for floor plans. */
    const [view, setView] = useState<Box | null>(null);
    const showInteriors = usePreferencesStore(s => s.showInteriors);
    const { data: index } = useIndoorIndex(showInteriors && view !== null);

    useEffect(() => {
        const map = mapRef.current?.getMap();
        if (!map) return;
        const update = () => {
            if (map.getZoom() < INDOOR_MAP.MIN_ZOOM) return setView(null);
            const bounds = map.getBounds();
            setView([bounds.getWest(), bounds.getSouth(), bounds.getEast(), bounds.getNorth()]);
        };
        update();
        map.on('moveend', update);
        return () => { map.off('moveend', update); };
    }, [mapRef, mapLoaded]);

    useEffect(() => {
        const shown = useViewportStore.getState().indoorStation;
        setIndoorView(view !== null, showInteriors && view && index ? activeIndoorStation(index, view, shown) : null);
    }, [showInteriors, view, index, setIndoorView]);
};
