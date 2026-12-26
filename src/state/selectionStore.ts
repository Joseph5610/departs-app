import { create } from 'zustand';
import type { OpenedLine, TripTwin } from '@/types';

interface SelectionState {
    isFollowing: boolean;
    selectedLine: string | null;
    /** The one network whose departures a board shared by two shows (its city slug); null shows both. */
    boardNetwork: string | null;
    /** Line filter the next opened stop starts with, then cleared; a pinned line's card sets it. */
    pendingLine: string | null;
    /** The trip the opened stop was reached from, highlighted on its board. */
    highlightedTripId: string | null;
    pendingTripId: string | null;
    /** The stop a trip was opened from, from a departure board: where a departure reminder is offered. */
    boardingStop: { tripId: string; stopId: string } | null;
    /** The departure a trip was opened from, which its toolbar pins; null for a neighbouring network's. */
    openedLine: OpenedLine | null;
    /** The neighbouring network's copy of a trip, as the board it was opened from paired them. */
    tripTwin: { tripId: string; twin: TripTwin } | null;
    /** The neighbouring networks' trips whose timetables showed them not to be the open trip. */
    refutedTwins: { tripId: string; twinTripIds: readonly string[] } | null;
}

interface SelectionActions {
    setIsFollowing: (isFollowing: boolean) => void;
    toggleLineFilter: (line: string | null) => void;
    setBoardNetwork: (city: string | null) => void;
    presetLineFilter: (line: string) => void;
    presetTripHighlight: (tripId: string) => void;
    setBoardingStop: (tripId: string, stopId: string | null) => void;
    setOpenedLine: (openedLine: OpenedLine | null) => void;
    setTripTwin: (tripId: string, twin: TripTwin | null) => void;
    refuteTwin: (tripId: string, twinTripId: string) => void;
    /** Applies the presets for a newly opened stop, or clears the filter and highlight when none is pending. */
    resetStopSelection: () => void;
}

export interface SelectionStore extends SelectionState {
    actions: SelectionActions;
}

export const useSelectionStore = create<SelectionStore>((set) => ({
    isFollowing: false,
    selectedLine: null,
    boardNetwork: null,
    pendingLine: null,
    highlightedTripId: null,
    pendingTripId: null,
    boardingStop: null,
    openedLine: null,
    tripTwin: null,
    refutedTwins: null,

    actions: {
        setIsFollowing: (isFollowing) => set({ isFollowing }),

        toggleLineFilter: (line) =>
            set((state) => ({
                selectedLine: state.selectedLine === line ? null : line,
            })),

        setBoardNetwork: (boardNetwork) => set({ boardNetwork, selectedLine: null }),

        presetLineFilter: (line) => set({ pendingLine: line }),

        presetTripHighlight: (tripId) => set({ pendingTripId: tripId }),

        setBoardingStop: (tripId, stopId) => set({ boardingStop: stopId ? { tripId, stopId } : null }),

        setOpenedLine: (openedLine) => set({ openedLine }),

        setTripTwin: (tripId, twin) => set({ tripTwin: twin ? { tripId, twin } : null }),

        refuteTwin: (tripId, twinTripId) =>
            set(({ refutedTwins: known }) => ({
                refutedTwins: { tripId, twinTripIds: known?.tripId === tripId ? [...known.twinTripIds, twinTripId] : [twinTripId] },
            })),

        resetStopSelection: () => set((state) => ({
            selectedLine: state.pendingLine,
            boardNetwork: null,
            pendingLine: null,
            highlightedTripId: state.pendingTripId,
            pendingTripId: null,
        })),
    },
}));
