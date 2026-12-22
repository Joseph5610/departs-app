import type React from 'react';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { cn } from '@/lib/cn';
import { Drawer, DrawerContent, DrawerTitle } from '@/components/ui/drawer';
import { SHEET } from '@/config/ui';
import { readSafeArea } from '@/lib/safeArea';
import { remScale } from '@/lib/remScale';
import { halfSnap, peekGapPx, snapHeight, type SnapPoint } from '@/lib/sheetMorph';
import { useSheetMorph } from '@/hooks/features/useSheetMorph';
import { useToolbarFold } from '@/hooks/features/useToolbarFold';

const { TAP_SLOP_PX } = SHEET;

/**
 * The popup is exactly the full height, so a drag past it meets resistance at once; the fill below it
 * reaches a screen down, so an overdrag never shows the map.
 */
const sheetStyle = ({ full, peek, capsulePx }: Heights, startsAtPeek: boolean, height: number | null) => ({
    // Base UI measures its offset a frame after the popup resizes, which would flick the sheet up; a resting sheet takes it from the detent.
    ...(height !== null && { '--drawer-y': `calc(${full} - ${height}px + var(--drawer-swipe-movement-y))` }),
    // The sheet's shape for its first frame, before useSheetMorph has measured it.
    '--sheet-morph': startsAtPeek ? 0 : 1,
    '--sheet-glass-height': startsAtPeek ? `${capsulePx}px` : '100%',
    // Below the peek's offset a drag only resists, then stops; Base UI brings the sheet back on release.
    '--peek-y': `calc(${full} - ${peek})`,
    '--translate-y': `min(var(--drawer-y), calc(var(--peek-y) + (var(--drawer-y) - var(--peek-y)) * ${SHEET.OVERDRAG_RATE}), calc(var(--peek-y) + ${SHEET.OVERDRAG_MAX_PX}px))`,
    '--drawer-content-height': full,
    '--drawer-content-max-height': full,
    '--bleed': 'var(--app-height)',
    '--panel-gutter': '1rem',
}) satisfies React.CSSProperties;

/**
 * The header's and the card's natural height together while `active`, null otherwise; follows the card as it grows.
 * Null too while the card is still loading (shorter than `minPx`), and for another card's stale measure.
 */
const useFitHeight = (active: boolean, header: React.RefObject<HTMLDivElement | null>, card: React.RefObject<HTMLDivElement | null>, cardKey: string | null, minPx: number) => {
    const [fit, setFit] = useState<{ key: string | null; height: number } | null>(null);
    useLayoutEffect(() => {
        const headerEl = header.current, cardEl = card.current;
        if (!active || !headerEl || !cardEl) return;
        // A card that scrolls inside itself marks its scroller, whose hidden overflow counts too; it may mount after the card (lazy).
        let scroller: Element | null = null;
        // Rendered before the browser paints, so the sheet never shows a frame at a stale height.
        const observer = new ResizeObserver(() => {
            const next = cardEl.querySelector('[data-fit-scroller]');
            if (next !== scroller) {
                scroller = next;
                if (next) observer.observe(next);
                if (next?.firstElementChild) observer.observe(next.firstElementChild);
            }
            const hidden = scroller ? scroller.scrollHeight - scroller.clientHeight : 0;
            flushSync(() => setFit({ key: cardKey, height: Math.ceil(headerEl.offsetHeight + cardEl.scrollHeight + hidden) }));
        });
        observer.observe(headerEl);
        observer.observe(cardEl);
        return () => observer.disconnect();
    }, [active, header, card, cardKey]);
    return active && fit && fit.key === cardKey && fit.height > minPx ? fit.height : null;
};

/** Each card, and the home, eases in when it replaces what the sheet showed. */
const CARD_ENTER = 'motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-bottom-2 motion-safe:duration-200';

interface Heights {
    peek: SnapPoint;
    full: SnapPoint;
    /** The peek capsule's own height, without the gap under it; it grows with the user's text size. */
    capsulePx: number;
}

/**
 * The peek is the floating capsule plus the gap under it; the full height is the screen minus the status
 * bar and a small gap, like the Maps app's large sheet.
 */
const bottomInset = () => Math.max(
    readSafeArea('bottom'),
    document.documentElement.classList.contains('standalone') ? SHEET.STANDALONE_BOTTOM_INSET_PX : 0,
);

const measureHeights = (): Heights => {
    const capsulePx = Math.round(SHEET.PEEK_CONTENT_PX * remScale());
    return {
        capsulePx,
        peek: `${capsulePx + peekGapPx(bottomInset())}px`,
        full: `${Math.round(window.innerHeight - Math.max(readSafeArea('top'), SHEET.FULL_TOP_MIN_INSET_PX) - SHEET.FULL_TOP_GAP_PX)}px`,
    };
};

const sameHeights = (a: Heights, b: Heights) => a.peek === b.peek && a.full === b.full && a.capsulePx === b.capsulePx;

/** Whether a touch starts in the home indicator's strip, where iOS's swipe home begins. */
const inHomeIndicator = (clientY: number) => clientY > window.innerHeight - readSafeArea('bottom');

type Detent = 'peek' | 'half' | 'full';

const DETENTS: Detent[] = ['peek', 'half', 'full'];

const atLeast = (detent: Detent, min: Detent): Detent => (DETENTS.indexOf(detent) >= DETENTS.indexOf(min) ? detent : min);
const heightOf = (point: SnapPoint): number => snapHeight(point, window.innerHeight);

/**
 * Where a flick down from `from` lands: the lower detent nearest the sheet's height at release, so a
 * short flick steps down one detent and a long one carries on; never `from` itself.
 */
const landingBelow = (from: Detent, releasedHeight: number, points: Record<Detent, SnapPoint>): Detent => {
    const lower = DETENTS.slice(0, Math.max(1, DETENTS.indexOf(from)));
    return lower.reduce((best, d) => (Math.abs(heightOf(points[d]) - releasedHeight) < Math.abs(heightOf(points[best]) - releasedHeight) ? d : best), lower[lower.length - 1]);
};

interface MobileSheetProps {
    /** Whether a card (stop, trip, settings...) is shown instead of the home content. */
    isOpen: boolean;
    /** Identifies the open card; a new one lifts the sheet to `minSnap`. */
    cardKey: string | null;
    /** The height a newly opened card needs at least. */
    minSnap: 'half' | 'full';
    /** The card's middle height is its content's own, and it opens there however high the sheet stood. */
    fitsContent?: boolean;
    /** Each change collapses the sheet to its peek. */
    collapseRequest?: number;
    header: React.ReactNode;
    subHeader?: React.ReactNode;
    /** The card's content brings its own scroll container. */
    selfScrolling?: boolean;
    /** The home's fixed top row (search); in the header so a mouse can drag the sheet by it. */
    homeHeader?: React.ReactNode;
    /** The card's bottom toolbar, told whether scrolling folded it. */
    toolbar?: (collapsed: boolean) => React.ReactNode;
    /** The home content, told whether the sheet is at full height (the only height its list scrolls at) and at its peek (where none of it shows). */
    home?: (isFull: boolean, isPeek: boolean) => React.ReactNode;
    /** Rides above the sheet's top edge, hidden at full height. */
    floating?: (hidden: boolean) => React.ReactNode;
    onDismiss: () => void;
    /** The Escape key: one step back, where there is one. */
    onEscape: () => void;
    children: React.ReactNode;
}

/**
 * The one mobile sheet: the home content, or a card pushed over it, at three fixed heights.
 * Only the user moves it, except that opening a card lifts it to the card's minimum height and closing
 * the card puts back the home's own height (the bottom, when the card was swiped away).
 * Content scrolls only at full height, so at the lower heights every vertical drag moves the sheet
 * and scrolling down with a wheel raises it to full.
 */
export const MobileSheet = ({ isOpen, cardKey, minSnap, fitsContent = false, collapseRequest, header, subHeader, selfScrolling, homeHeader, toolbar, home, floating, onDismiss, onEscape, children }: MobileSheetProps) => {
    const { t } = useTranslation();

    // The heights by name, so they can follow the screen while the sheet keeps its place.
    // Base UI keeps a stale height if the popup regrows before its shrink renders (iOS resume), so follow the screen only once it settles.
    const popupRef = useRef<HTMLDivElement>(null);
    const [heights, setHeights] = useState(measureHeights);
    // A screen change (the safe area arriving, the browser's bars) moves the detents; the sheet follows at once, without sliding.
    useLayoutEffect(() => {
        const popup = popupRef.current;
        if (!popup) return;
        popup.style.transition = 'none';
        const frame = requestAnimationFrame(() => requestAnimationFrame(() => { popup.style.transition = ''; }));
        return () => cancelAnimationFrame(frame);
    }, [heights]);
    useEffect(() => {
        let timer: number | undefined;
        const update = () => {
            window.clearTimeout(timer);
            if (document.visibilityState === 'hidden') return;
            timer = window.setTimeout(() => {
                const next = measureHeights();
                setHeights(prev => (sameHeights(prev, next) ? prev : next));
            }, SHEET.RESIZE_SETTLE_MS);
        };
        window.addEventListener('resize', update);
        document.addEventListener('visibilitychange', update);
        update();
        return () => {
            window.clearTimeout(timer);
            window.removeEventListener('resize', update);
            document.removeEventListener('visibilitychange', update);
        };
    }, []);
    useEffect(() => {
        document.documentElement.style.setProperty('--sheet-peek', String(heights.peek));
    }, [heights.peek]);
    const headerRef = useRef<HTMLDivElement>(null);
    const fitRef = useRef<HTMLDivElement>(null);
    // Shorter than the peek's capsule, a card is still loading: fitting it would fold the sheet into the capsule and back.
    const fitHeight = useFitHeight(fitsContent && isOpen, headerRef, fitRef, cardKey, heightOf(heights.peek) + heights.capsulePx);
    const points = useMemo<Record<Detent, SnapPoint>>(() => ({
        peek: heights.peek,
        // A card as tall as the full height keeps the usual half, as two equal detents would make full unreachable.
        half: fitHeight === null || fitHeight >= heightOf(heights.full) ? halfSnap(window.innerHeight) : `${fitHeight}px`,
        full: heights.full,
    }), [heights, fitHeight]);
    const snapPoints = useMemo(() => DETENTS.map(d => points[d]), [points]);
    const [startsAtPeek] = useState(cardKey === null);

    // A card open from the first render (a shared stop link) starts at its own height; null while a swipe-close is undone.
    const [detent, setDetent] = useState<Detent | null>(() => (cardKey === null ? 'peek' : minSnap));
    const swipeCloseFromRef = useRef<Detent>('peek');
    const swipeCloseHeightRef = useRef(0);
    const swipeCollapseRef = useRef(false);

    // The iOS swipe home starts on the sheet and drags it up first, so a drag the app is hidden right after is undone.
    const lastDragRef = useRef<{ from: Detent; at: number } | null>(null);
    useEffect(() => {
        const onVisibilityChange = () => {
            const drag = lastDragRef.current;
            lastDragRef.current = null;
            if (document.visibilityState === 'hidden' && drag && performance.now() - drag.at < SHEET.HOME_GESTURE_UNDO_MS) setDetent(drag.from);
        };
        document.addEventListener('visibilitychange', onVisibilityChange);
        return () => document.removeEventListener('visibilitychange', onVisibilityChange);
    }, []);

    // The home keeps its own height: a card opens at least at `minSnap` and leaving it restores the home's.
    const [homeDetent, setHomeDetent] = useState<Detent>('peek');
    const [prevCardKey, setPrevCardKey] = useState(cardKey);
    if (cardKey !== prevCardKey) {
        setPrevCardKey(cardKey);
        const current = detent ?? 'peek';
        if (cardKey === null) {
            setDetent(homeDetent);
        } else {
            if (prevCardKey === null) setHomeDetent(current);
            setDetent(fitsContent ? 'half' : atLeast(current, minSnap));
        }
    }

    // A fitted card that outgrows the screen (a stop list opened) rises to full, where it scrolls; shrunk back, it returns to its fit.
    const overflowsFull = fitsContent && isOpen && fitHeight !== null && fitHeight >= heightOf(heights.full);
    const [prevOverflowsFull, setPrevOverflowsFull] = useState(overflowsFull);
    if (overflowsFull !== prevOverflowsFull) {
        setPrevOverflowsFull(overflowsFull);
        if (overflowsFull && detent === 'half') setDetent('full');
        else if (!overflowsFull && detent === 'full' && fitsContent && isOpen) setDetent('half');
    }

    const [prevCollapseRequest, setPrevCollapseRequest] = useState(collapseRequest);
    if (collapseRequest !== prevCollapseRequest) {
        setPrevCollapseRequest(collapseRequest);
        setDetent('peek');
        setHomeDetent('peek');
    }

    const isFull = detent === 'full';
    const restingHeight = detent ? heightOf(points[detent]) : null;
    const style = useMemo(() => sheetStyle(heights, startsAtPeek, restingHeight), [heights, startsAtPeek, restingHeight]);

    const scrimRef = useRef<HTMLDivElement>(null);
    const contentRef = useRef<HTMLDivElement>(null);
    const toolbarRef = useRef<HTMLDivElement>(null);
    useSheetMorph({ popup: popupRef, header: headerRef, scrim: scrimRef, content: contentRef, toolbar: toolbarRef }, points, heights.capsulePx, detent);

    const { folded: isToolbarFolded, onScroll: onCardScroll } = useToolbarFold(`${cardKey}|${isFull}`);

    /** A tap on the grabber steps to the neighbouring height, as iOS does: peek to half, half to full, full back to half. */
    const cycleDetent = () => setDetent(detent === 'half' ? 'full' : 'half');

    /** Below full height nothing scrolls, so keyboard focus reaching a row under the screen's edge or the toolbar raises the sheet to it. */
    const revealFocus = (e: React.FocusEvent) => {
        if (isFull || !e.target.matches(':focus-visible')) return;
        const visibleTo = toolbarRef.current?.firstElementChild?.getBoundingClientRect().top ?? window.innerHeight;
        if (e.target.getBoundingClientRect().bottom > visibleTo) setDetent('full');
    };

    return (
        <>
            <div
                ref={scrimRef}
                aria-hidden="true"
                className="pointer-events-none fixed inset-0 z-499 scrim opacity-0"
            />
            <Drawer
                open={true}
                onOpenChange={(open, details) => {
                    if (open) return;
                    details.cancel();
                    if (details.reason === 'swipe') swipeCollapseRef.current = true;
                    else if (details.reason === 'escape-key' && isOpen) onEscape();
                }}
                snapPoints={snapPoints}
                snapPoint={detent ? points[detent] : null}
                onSnapPointChange={(point, details) => {
                    // A flick down reads as a swipe-close; the sheet lands on the nearest lower height instead.
                    if (point === null) {
                        if (details.reason === 'swipe') {
                            swipeCloseFromRef.current = detent ?? 'peek';
                            // The popup still sits where the finger left it.
                            swipeCloseHeightRef.current = popupRef.current ? window.innerHeight - popupRef.current.getBoundingClientRect().top : 0;
                        }
                        setDetent(null);
                        return;
                    }
                    // A canceled swipe-close restores the previous snap point right after onOpenChange.
                    if (swipeCollapseRef.current) {
                        swipeCollapseRef.current = false;
                        const from = swipeCloseFromRef.current;
                        setDetent(from === 'peek' ? 'peek' : landingBelow(from, swipeCloseHeightRef.current, points));
                        // Swiped away, the card leaves the home at the bottom too.
                        if (from === 'peek' && isOpen) {
                            setHomeDetent('peek');
                            onDismiss();
                        }
                        return;
                    }
                    if (detent) lastDragRef.current = { from: detent, at: performance.now() };
                    setDetent(DETENTS.find(d => points[d] === point) ?? 'peek');
                }}
                modal={false}
                disablePointerDismissal={true}
            >
                <DrawerContent
                    ref={popupRef}
                    variant="glassy"
                    glassClassName="sheet-glass"
                    className="outline-none text-foreground"
                    style={style}
                    initialFocus={false}
                    aria-describedby={undefined}
                    data-testid={isOpen ? 'detail-panel' : 'home-sheet'}
                    // Base UI starts its drag from the viewport's handlers; stopping here leaves the swipe home to iOS.
                    onPointerDown={(e) => { if (e.pointerType === 'touch' && inHomeIndicator(e.clientY)) e.stopPropagation(); }}
                    onTouchStart={(e) => { if (inHomeIndicator(e.touches[0].clientY)) e.stopPropagation(); }}
                    // Content below full height does not scroll, so a mouse wheel or trackpad raises the sheet instead.
                    onWheel={(e) => {
                        if (!isFull && e.deltaY > 0) setDetent('full');
                        // Scrolled back to its top, the list hands a further upward wheel to the sheet.
                        else if (isFull && e.deltaY < 0 && !(e.target instanceof Element && e.target.closest('[data-panel-scroller]')?.scrollTop)) setDetent('half');
                    }}
                    header={
                        <div ref={headerRef} className="relative shrink-0 flex flex-col">
                            {floating?.(isFull)}
                            {/* Not a <button>: Base UI never starts a mouse drag on one, and this is the handle a mouse drags by. */}
                            <div
                                role="button"
                                aria-expanded={detent !== 'peek'}
                                tabIndex={0}
                                // The drag handling captures the pointer and swallows the click; a tap is a release where it went down.
                                onPointerDown={(e) => {
                                    const { clientX, clientY } = e;
                                    const done = new AbortController();
                                    window.addEventListener('pointerup', (up) => {
                                        done.abort();
                                        if (Math.hypot(up.clientX - clientX, up.clientY - clientY) < TAP_SLOP_PX) cycleDetent();
                                    }, { signal: done.signal });
                                    window.addEventListener('pointercancel', () => done.abort(), { signal: done.signal });
                                }}
                                // A screen reader's click comes with no pointer events before it.
                                onClick={(e) => { if (e.detail === 0) cycleDetent(); }}
                                onKeyDown={(e) => {
                                    const step = e.key === 'ArrowUp' ? 1 : e.key === 'ArrowDown' ? -1 : 0;
                                    if (step) {
                                        e.preventDefault();
                                        const at = DETENTS.indexOf(detent ?? 'peek') + step;
                                        if (at >= 0 && at < DETENTS.length) setDetent(DETENTS[at]);
                                        return;
                                    }
                                    if (e.key !== 'Enter' && e.key !== ' ') return;
                                    e.preventDefault();
                                    cycleDetent();
                                }}
                                aria-label={t('home.resizeSheet')}
                                className="relative flex h-[calc(0.75rem+0.25rem*var(--sheet-morph,1))] w-full shrink-0 cursor-grab items-center justify-center rounded-t-sheet outline-none before:absolute before:inset-x-1/4 before:-top-7 before:bottom-0 focus-visible:ring-2 focus-visible:ring-ring active:cursor-grabbing"
                                data-testid="home-sheet-grabber"
                            >
                                <span className="h-1 w-9 rounded-full bg-handle" />
                            </div>
                            {isOpen ? (
                                <div key={cardKey} className={CARD_ENTER}>
                                    <div data-peek={detent === 'peek' || undefined} className="group/sheet-header sheet-row-gutter">{header}</div>
                                    {subHeader && <div className="w-full opacity-(--sheet-content-opacity,1) [visibility:var(--sheet-content-visibility,visible)]">{subHeader}</div>}
                                </div>
                            ) : (
                                <>
                                    <DrawerTitle className="sr-only">{t('search.placeholder')}</DrawerTitle>
                                    {homeHeader}
                                </>
                            )}
                        </div>
                    }
                >
                    <div ref={contentRef} onFocus={revealFocus} className="flex flex-1 min-h-0 flex-col">
                        {!isOpen ? (
                            <div key="home" className={cn("flex flex-1 min-h-0 flex-col", CARD_ENTER)}>{home?.(isFull, detent === 'peek')}</div>
                        ) : selfScrolling ? (
                            <div key={cardKey} ref={fitRef} className={cn("flex min-h-0 flex-col", fitsContent ? "shrink" : "flex-1", CARD_ENTER)}>{children}</div>
                        ) : (
                            <div
                                key={cardKey}
                                onScroll={toolbar ? onCardScroll : undefined}
                                data-panel-scroller
                                className={cn("flex-1 min-h-0 px-(--panel-gutter) overscroll-contain scroll-edge", isFull ? "overflow-y-auto" : "overflow-hidden", toolbar && "scroll-edge-toolbar scroll-pb-[calc(env(safe-area-inset-bottom,0px)+6.5rem)]")}
                            >
                                {/* The entrance runs on the content: the scroller's own animations drive its edge fade. */}
                                <div className={cn(toolbar ? "pb-[calc(env(safe-area-inset-bottom,0px)+6.5rem)]" : "pb-[calc(env(safe-area-inset-bottom,0px)+1.5rem)]", CARD_ENTER)}>{children}</div>
                            </div>
                        )}
                    </div>
                </DrawerContent>
            </Drawer>
            <div ref={toolbarRef} className="relative z-501">{isOpen && toolbar?.(isFull && isToolbarFolded)}</div>
        </>
    );
};
