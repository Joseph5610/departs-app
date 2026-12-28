import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import { LOCATION_PRIVACY } from '@/config/data';
import { isViewTooWide, type Camera } from '@/domain/cities';
import { FLEET_VIEW, SHARED_GROUND } from '@/config/map';
import '@/lib/zodConfig';
import { z } from 'zod/mini';

interface ViewportState {
    bounds: string | null;
    debouncedBounds: string | null;
    /** The view as `south,west,north,east` at any zoom, settled after a move: which networks are in it (`debouncedBounds` is null zoomed out). */
    viewBox: string | null;
    /** The view is close enough that a neighbour's own platforms matter (`SHARED_GROUND.PLATFORMS_FROM_ZOOM`). */
    isPlatformZoom: boolean;
    /** The last `viewBox` close enough to show vehicles: zoomed out further, the fleet poll keeps its networks and pauses. */
    fleetViewBox: string | null;
    routeFilter: string[] | null;
    selectedPlaceId: string | null;
    /** Where the map was last left, coarsened, to reopen there; kept on the device only. */
    savedCamera: Camera | null;
    savedCameraAt: number;
    /** When the user last moved the map themselves; a later automatic move must not undo it. */
    userMovedAt: number;
    /** The map is close enough for station floor plans. */
    isIndoorZoom: boolean;
    /** The station whose floor plan is shown; which one depends on the one shown before (`activeIndoorStation`). */
    indoorStation: string | null;
    /** The floor last picked at each station; a floor of one means nothing at another. */
    indoorFloors: Readonly<Record<string, number>>;
}

interface ViewportActions {
    setBounds: (bounds: string | null) => void;
    setDebouncedBounds: (bounds: string | null) => void;
    setViewBox: (box: string | null, zoom: number) => void;
    setRouteFilter: (filter: string[] | null) => void;
    setSelectedPlaceId: (id: string | null) => void;
    saveCamera: (camera: Camera, at: number) => void;
    markUserMoved: (at: number) => void;
    setIndoorView: (isIndoorZoom: boolean, indoorStation: string | null) => void;
    setIndoorFloor: (station: string, level: number) => void;
}

export interface ViewportStore extends ViewportState {
    actions: ViewportActions;
}

const CAMERA_FACTOR = 10 ** LOCATION_PRIVACY.SAVED_LOCATION_DECIMALS;
const coarsen = (value: number) => Math.round(value * CAMERA_FACTOR) / CAMERA_FACTOR;

/** A saved map view; `z.number()` refuses NaN and infinities, so the map never opens at one. */
const savedViewSchema = z.looseObject({
    savedCamera: z.object({ lat: z.number(), lng: z.number(), zoom: z.number() }),
    savedCameraAt: z.number(),
});

export const useViewportStore = create<ViewportStore>()(
    persist(
        (set) => ({
            bounds: null,
            debouncedBounds: null,
            viewBox: null,
            isPlatformZoom: false,
            fleetViewBox: null,
            routeFilter: null,
            selectedPlaceId: null,
            savedCamera: null,
            savedCameraAt: 0,
            userMovedAt: 0,
            isIndoorZoom: false,
            indoorStation: null,
            indoorFloors: {},

            actions: {
                setBounds: (bounds) => set({ bounds }),
                setDebouncedBounds: (debouncedBounds) => set({ debouncedBounds }),
                setViewBox: (viewBox, zoom) => set({
                    viewBox,
                    isPlatformZoom: zoom >= SHARED_GROUND.PLATFORMS_FROM_ZOOM,
                    ...(!isViewTooWide(viewBox, FLEET_VIEW.MAX_SPAN_DEG) && { fleetViewBox: viewBox }),
                }),
                setRouteFilter: (routeFilter) => set({ routeFilter }),
                setSelectedPlaceId: (selectedPlaceId) => set({ selectedPlaceId }),
                saveCamera: ({ lat, lng, zoom }, at) => set({ savedCamera: { lat: coarsen(lat), lng: coarsen(lng), zoom: Math.round(zoom * 10) / 10 }, savedCameraAt: at }),
                markUserMoved: (userMovedAt) => set({ userMovedAt }),
                setIndoorView: (isIndoorZoom, indoorStation) => set({ isIndoorZoom, indoorStation }),
                setIndoorFloor: (station, level) => set(({ indoorFloors }) => ({ indoorFloors: { ...indoorFloors, [station]: level } })),
            },
        }),
        {
            name: 'departs-last-view',
            storage: createJSONStorage(() => localStorage),
            version: 1,
            partialize: (state) => ({ savedCamera: state.savedCamera, savedCameraAt: state.savedCameraAt }),
            // A damaged entry is dropped, not trusted: the map would open at NaN.
            merge: (persisted, current) =>
                z.validate(savedViewSchema, persisted) ? { ...current, savedCamera: persisted.savedCamera, savedCameraAt: persisted.savedCameraAt } : current,
        }
    )
);
