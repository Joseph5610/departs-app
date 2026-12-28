import type { Map } from 'maplibre-gl';
import { useCallback, useRef } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useSelectionStore } from '@/state/selectionStore';
import { useViewportStore } from '@/state/viewportStore';
import { useMapMetadataStore } from '@/state/mapMetadataStore';
import { addAllIcons } from '@/lib/map/icons';
import { coverageQueryOptions, modeColorsOf } from '@/hooks/data/useNetworkCoverage';
import { snapBoundsToTiles } from '@/lib/map/view';
import { VEHICLE_BOUNDS_GRID, MAP_DATA, WATERWAY_LABEL_LAYER } from '@/config/map';

const round = (num: number) => Math.round(num * 1000) / 1000;

/** The map's view as `south,west,north,east`, at any zoom. */
const viewBoxOf = (map: Map): string => {
    const b = map.getBounds();
    return `${round(b.getSouth())},${round(b.getWest())},${round(b.getNorth())},${round(b.getEast())}`;
};

/**
 * Hook to manage MapLibre events and sync them with global stores.
 * Used by the Map component to decouple event logic from the UI.
 */
export const useMapEvents = () => {
    const queryClient = useQueryClient();
    const { setMapLoaded, setLabelLayerId } = useMapMetadataStore(s => s.actions);

    const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

    const isFollowing = useSelectionStore(s => s.isFollowing);
    const selActions = useSelectionStore(s => s.actions);
    const bounds = useViewportStore(s => s.bounds);
    const vpActions = useViewportStore(s => s.actions);

    const getRoundedBounds = useCallback((map: Map) => {
        const b = map.getBounds();
        const zoom = map.getZoom();
        if (!b || zoom < MAP_DATA.MIN_ZOOM) return null;

        if (VEHICLE_BOUNDS_GRID.ENABLED) {
            const tileZoom = Math.max(0, Math.floor(zoom) - VEHICLE_BOUNDS_GRID.TILE_ZOOM_OFFSET);
            return snapBoundsToTiles(b.getSouth(), b.getWest(), b.getNorth(), b.getEast(), tileZoom)
                .map((v) => v.toFixed(5))
                .join(',');
        }

        return viewBoxOf(map);
    }, []);

    const onMove = useCallback((evt: { viewState: { zoom: number }; target: Map; originalEvent?: unknown }) => {
        if (evt.originalEvent) vpActions.markUserMoved(Date.now());
        if (evt.originalEvent && isFollowing) {
            selActions.setIsFollowing(false);
        }

        if (isFollowing) return;
        if (!evt.originalEvent) return;

        const { zoom } = evt.viewState;
        const currentBounds = getRoundedBounds(evt.target);

        if (debounceRef.current) clearTimeout(debounceRef.current);
        debounceRef.current = setTimeout(() => {
            vpActions.setViewBox(viewBoxOf(evt.target), evt.target.getZoom());
            vpActions.setDebouncedBounds(currentBounds);
            vpActions.setBounds(currentBounds);
        }, MAP_DATA.BOUNDS_DEBOUNCE_MS);

        if (zoom < MAP_DATA.MIN_ZOOM && bounds !== null) {
            vpActions.setBounds(null);
        }
    }, [bounds, isFollowing, getRoundedBounds, vpActions, selActions]);

    const onMoveEnd = useCallback((evt: { viewState: { latitude: number; longitude: number; zoom: number }; target: Map; originalEvent?: unknown }) => {
        // Filtering is client-side, so the view follows a followed vehicle too; only the saved view stays put.
        const currentBounds = getRoundedBounds(evt.target);
        if (debounceRef.current) clearTimeout(debounceRef.current);
        vpActions.setBounds(currentBounds);
        vpActions.setDebouncedBounds(currentBounds);
        vpActions.setViewBox(viewBoxOf(evt.target), evt.target.getZoom());
        if (isFollowing) return;

        const { latitude, longitude, zoom } = evt.viewState;
        vpActions.saveCamera({ lat: latitude, lng: longitude, zoom }, Date.now());
    }, [isFollowing, getRoundedBounds, vpActions]);

    const onDragStart = useCallback(() => {
        if (isFollowing) selActions.setIsFollowing(false);
    }, [isFollowing, selActions]);

    const onLoad = useCallback((evt: { target: Map }) => {
        const map = evt.target;
        // MapLibre opens the compact attribution on load and on crossing its width limit; the phone keeps only its button.
        const foldAttribution = () => map.getContainer().querySelector('.maplibregl-compact-show')?.classList.remove('maplibregl-compact-show');
        foldAttribution();
        map.on('resize', foldAttribution);
        map.once('remove', () => map.off('resize', foldAttribution));
        const style = map.getStyle();
        const layers = style?.layers;
        if (layers) {
            // Not the river names: the light basemap draws them under its roads, and the id has to hold after a theme switch.
            const firstLabelLayer = layers.find(layer => layer.type === 'symbol' && layer.layout?.['text-field'] && layer.id !== WATERWAY_LABEL_LAYER);
            if (firstLabelLayer) setLabelLayerId(firstLabelLayer.id);
        }
        addAllIcons(map, city => modeColorsOf(queryClient.getQueryData(coverageQueryOptions(city).queryKey)?.file));
        setMapLoaded(true);

        vpActions.setViewBox(viewBoxOf(map), map.getZoom());
        const initialBounds = getRoundedBounds(map);
        if (initialBounds) {
            vpActions.setBounds(initialBounds);
            vpActions.setDebouncedBounds(initialBounds);
        }
    }, [vpActions, getRoundedBounds, setLabelLayerId, setMapLoaded, queryClient]);

    return { onMove, onMoveEnd, onLoad, onDragStart };
};
