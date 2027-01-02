import React from 'react';
import { create } from 'zustand';
import type { MapRef } from 'react-map-gl/maplibre';
import { MAP_CAMERA } from '@/config/map';
import type { FlyToOptions, EaseToOptions } from 'maplibre-gl';

interface MapMetadataState {
    mapLoaded: boolean;
    labelLayerId: string | undefined;
    mapRef: React.RefObject<MapRef | null>;
}

interface MapMetadataActions {
    setMapLoaded: (loaded: boolean) => void;
    setLabelLayerId: (id: string | undefined) => void;
    /** `movesRegion`: once there, the region follows the map as after the user's own pan (`useAutoCitySwitch`). */
    flyTo: (options: FlyToOptions, eventData?: { movesRegion: true }) => void;
    /** Flies to a picked stop, place or point of sale, at the zoom its surroundings read at. */
    flyToPoint: (center: [number, number], eventData?: { movesRegion: true }) => void;
    easeTo: (options: EaseToOptions) => void;
    zoomIn: () => void;
    zoomOut: () => void;
}

export interface MapMetadataStore extends MapMetadataState {
    actions: MapMetadataActions;
}

export const useMapMetadataStore = create<MapMetadataStore>((set, get) => ({
    mapLoaded: false,
    labelLayerId: undefined,
    mapRef: React.createRef<MapRef>(),

    actions: {
        setMapLoaded: (mapLoaded) => set({ mapLoaded }),
        setLabelLayerId: (labelLayerId) => set({ labelLayerId }),
        flyTo: (options, eventData) => {
            const ref = get().mapRef;
            if (ref.current) {
                ref.current.flyTo(options, eventData);
            }
        },
        flyToPoint: (center, eventData) => get().actions.flyTo({ center, zoom: MAP_CAMERA.STOP_SELECT_ZOOM, duration: MAP_CAMERA.FLY_MS }, eventData),
        easeTo: (options) => {
            const ref = get().mapRef;
            if (ref.current) {
                ref.current.easeTo(options);
            }
        },
        zoomIn: () => {
            const ref = get().mapRef;
            if (ref.current) {
                ref.current.zoomIn();
            }
        },
        zoomOut: () => {
            const ref = get().mapRef;
            if (ref.current) {
                ref.current.zoomOut();
            }
        },
    },
}));
