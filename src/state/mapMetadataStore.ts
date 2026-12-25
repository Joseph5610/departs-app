import React from 'react';
import { create } from 'zustand';
import type { MapRef } from 'react-map-gl/maplibre';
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
