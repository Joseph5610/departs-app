import type React from 'react';
import { useEffect, useRef } from 'react';
import { GESTURES } from '@/config/ui';

/** Whether a drag this far from its start is, or may still become, a sideways swipe. */
const leansSideways = (dx: number, dy: number) => Math.abs(dx) >= Math.abs(dy) * 1.5;

type Gesture = { id: number; x: number; y: number; offset: number; dir: -1 | 1 | 0; phase: 'pending' | 'swiping' | 'held'; done: AbortController; holdTimer: number };

/**
 * A row's sideways swipe (touch): left runs `onLeft`, right runs `onRight`. The swipe moves the element in
 * `contentRef` without re-rendering and sets `--swipe-left` / `--swipe-right` (the action block's width),
 * `--swipe-block-transition`, `data-armed` and `data-swipe-label` on the element the handlers go on, so the
 * revealed action can follow; a mostly vertical drag is left to scrolling and the sheet. A finger that rests
 * instead opens the row's context menu, which iOS never does by itself.
 */
export const useSwipeAction = (onLeft: (() => void) | undefined, onRight?: () => void) => {
    const contentRef = useRef<HTMLDivElement>(null);
    const gesture = useRef<Gesture | null>(null);
    const heldOpen = useRef(false);
    const release = () => {
        window.clearTimeout(gesture.current?.holdTimer);
        gesture.current?.done.abort();
        gesture.current = null;
    };
    const hasAction = !!onLeft || !!onRight;
    useEffect(() => () => {
        window.clearTimeout(gesture.current?.holdTimer);
        gesture.current?.done.abort();
        gesture.current = null;
    }, [hasAction]);

    /** Whether a drag of `dx` heads towards an action this row has. */
    const allows = (dx: number) => (dx < 0 ? !!onLeft : dx > 0 ? !!onRight : true);

    const show = (host: HTMLElement, offset: number, animate: boolean) => {
        const content = contentRef.current;
        if (!content) return;
        content.style.transition = animate ? `transform ${GESTURES.SWIPE_SETTLE}` : '';
        content.style.transform = offset ? `translateX(${offset}px)` : '';
        const blockWidth = `${Math.max(0, Math.abs(offset) - GESTURES.SWIPE_BLOCK_GAP_PX)}px`;
        host.style.setProperty('--swipe-left', offset < 0 ? blockWidth : '0px');
        host.style.setProperty('--swipe-right', offset > 0 ? blockWidth : '0px');
        host.style.setProperty('--swipe-block-transition', animate ? `width ${GESTURES.SWIPE_SETTLE}` : 'width 0s');
        host.toggleAttribute('data-swiping', offset !== 0);
        host.toggleAttribute('data-armed', Math.abs(offset) >= GESTURES.SWIPE_ACTION_PX);
        host.toggleAttribute('data-swipe-label', Math.abs(offset) - GESTURES.SWIPE_BLOCK_GAP_PX >= GESTURES.SWIPE_LABEL_PX);
    };

    const end = (e: React.PointerEvent<HTMLElement>, commit: boolean) => {
        const g = gesture.current;
        if (!g || g.id !== e.pointerId) return;
        release();
        if (g.phase !== 'swiping') return;
        const action = commit && Math.abs(g.offset) >= GESTURES.SWIPE_ACTION_PX ? (g.dir < 0 ? onLeft : onRight) : undefined;
        // After the touchend: an action that swaps the sheet's card unmounts this row, and a touchend on a removed row never reaches the sheet, which then stays mid-drag.
        if (action) requestAnimationFrame(() => action());
        show(e.currentTarget, 0, true);
    };

    if (!hasAction) return { contentRef, handlers: {} };

    return {
        contentRef,
        handlers: {
            onPointerDown: (e: React.PointerEvent<HTMLElement>) => {
                if (e.pointerType === 'mouse' || gesture.current) return;
                const g: Gesture = { id: e.pointerId, x: e.clientX, y: e.clientY, offset: 0, dir: 0, phase: 'pending', done: new AbortController(), holdTimer: 0 };
                // The menu must know which departure under the row was held.
                const held = (e.target instanceof Element && e.target.closest('[data-departure]')) || e.currentTarget;
                heldOpen.current = false;
                g.holdTimer = window.setTimeout(() => {
                    // Still listening: the finger resting on the open menu must not drag the sheet under it.
                    g.phase = 'held';
                    heldOpen.current = true;
                    held.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: g.x, clientY: g.y }));
                }, GESTURES.LONG_PRESS_MS);
                gesture.current = g;
                // The sheet drags itself from a capturing document touchmove; one on the window runs first and keeps a sideways swipe from it.
                window.addEventListener('touchmove', (touch) => {
                    const t = touch.touches[0];
                    const dx = t.clientX - g.x;
                    if (touch.touches.length !== 1 || (g.phase === 'pending' && (!leansSideways(dx, t.clientY - g.y) || !allows(dx)))) return;
                    touch.stopPropagation();
                    if (g.phase !== 'pending' && touch.cancelable) touch.preventDefault();
                }, { capture: true, passive: false, signal: g.done.signal });
                // A pending drag lifted over another element never sends this row its pointerup.
                window.addEventListener('touchend', (touch) => {
                    if (touch.touches.length === 0 && gesture.current === g && g.phase !== 'swiping') release();
                }, { capture: true, signal: g.done.signal });
            },
            onPointerMove: (e: React.PointerEvent<HTMLElement>) => {
                const g = gesture.current;
                if (!g || g.id !== e.pointerId || g.phase === 'held') return;
                const dx = e.clientX - g.x;
                const dy = e.clientY - g.y;
                if (g.phase === 'pending') {
                    if (Math.max(Math.abs(dx), Math.abs(dy)) <= GESTURES.TAP_SLOP_PX) return;
                    if (!leansSideways(dx, dy) || !allows(dx)) { release(); return; }
                    window.clearTimeout(g.holdTimer);
                    g.phase = 'swiping';
                    g.dir = dx < 0 ? -1 : 1;
                    e.currentTarget.setPointerCapture(e.pointerId);
                }
                g.offset = g.dir < 0
                    ? Math.max(-GESTURES.SWIPE_MAX_PX, Math.min(0, dx))
                    : Math.min(GESTURES.SWIPE_MAX_PX, Math.max(0, dx));
                show(e.currentTarget, g.offset, false);
            },
            // Lifting the finger after the menu opened must neither tap the row nor close the menu.
            onTouchEnd: (e: React.TouchEvent<HTMLElement>) => {
                if (!heldOpen.current) return;
                heldOpen.current = false;
                if (e.cancelable) e.preventDefault();
            },
            onPointerUp: (e: React.PointerEvent<HTMLElement>) => end(e, true),
            onPointerCancel: (e: React.PointerEvent<HTMLElement>) => end(e, false),
        },
    };
};
