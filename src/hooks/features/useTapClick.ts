import type React from 'react';
import { useRef } from 'react';
import { GESTURES } from '@/config/ui';
import type { Departure, DepartureClickHandler } from '@/types';
import { departureToOpen } from '@/domain/departures';
import { matchRoutePath } from '@/lib/routes';
import { useSelectionStore } from '@/state/selectionStore';

/**
 * Click handlers that fire `onTap` only for a tap, not for the release of a drag that started on the element
 * (scrolling the board or swiping the sheet). Keyboard activation always counts.
 */
const useTapClick = (onTap: () => void) => {
    const start = useRef<{ x: number; y: number } | null>(null);
    return {
        onPointerDown: (e: React.PointerEvent) => {
            start.current = { x: e.clientX, y: e.clientY };
        },
        onClick: (e: React.MouseEvent) => {
            if (e.detail === 0) {
                onTap();
                return;
            }
            const from = start.current;
            start.current = null;
            if (from && Math.hypot(e.clientX - from.x, e.clientY - from.y) < GESTURES.TAP_SLOP_PX) onTap();
        },
    };
};

/** Tap handlers that open the trip of `row`, for any element showing a departure; the trip learns the stop it was opened from. */
export const useDepartureTap = (row: Departure, onDepartureClick: DepartureClickHandler) => {
    const { setBoardingStop, setOpenedLine, setTripTwin } = useSelectionStore(s => s.actions);
    return useTapClick(() => {
        const dep = departureToOpen(row);
        if (!dep) return;
        const stopId = dep.platformStopId ?? dep.stopId ?? null;
        setBoardingStop(dep.tripId, stopId);
        // A pin belongs to the board's own network, so a neighbour's line on a shared board has none.
        setOpenedLine(stopId && !dep.city ? {
            tripId: dep.tripId, line: String(dep.line), headsign: dep.headsign, stopId,
            boardId: matchRoutePath(window.location.pathname).stopId ?? null,
        } : null);
        setTripTwin(dep.tripId, dep.twin ?? null);
        onDepartureClick(dep.tripId, dep.vehicleId, dep);
    });
};
