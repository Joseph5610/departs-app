import React, { memo, useEffect, useRef } from 'react';
import { ChevronLeft } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { cn } from '@/lib/cn';
import { DrawerTitle } from '@/components/ui/drawer';
import {
    Sheet,
    SheetContent,
    SheetTitle,
    type DialogRootChangeEventDetails
} from '@/components/ui/sheet';
import { Button } from '@/components/ui/button';
import { PlatformCircle } from '@/components/PlatformCircle';
import { useIsMobile } from '@/hooks/useIsMobile';
import { useUiStore } from '@/state/uiStore';

import { ScrollArea } from '@/components/ui/scroll-area';
import { useToolbarFold } from '@/hooks/features/useToolbarFold';
import { MobileSheet } from './MobileSheet';
import { SidebarResizeHandle } from './SidebarResizeHandle';
import { CloseIcon } from '@/components/CloseIcon';

interface DetailPanelProps {
    isOpen: boolean;
    onClose: () => void;
    onBack?: () => void;
    title?: React.ReactNode;
    platformCode?: string;
    id?: string;
    subHeader?: React.ReactNode;
    /** Buttons shown left of the close button; a stop shows its own in the sub-header instead. */
    actions?: React.ReactNode;
    /** Each change collapses the mobile sheet to its peek. */
    collapseRequest?: number;
    /** Mobile only: rides above the sheet's top edge, hidden while the sheet is fully open. */
    floating?: (hidden: boolean) => React.ReactNode;
    /** Mobile only: the home's top row, in the sheet header while no panel is open. */
    homeHeader?: React.ReactNode;
    /** The card's floating bottom toolbar, told whether scrolling folded it. */
    toolbar?: (collapsed: boolean) => React.ReactNode;
    /** Mobile only: shown in the sheet while no panel is open; told whether the sheet is at full height and whether at its peek. */
    home?: (isFull: boolean, isPeek: boolean) => React.ReactNode;
    /** Mobile only: the height the panel opens at least at. */
    minSnap?: 'half' | 'full';
    /** Mobile only: the card's middle height is its content's own. */
    fitsContent?: boolean;
    /** Mobile only: the content brings its own scroll container. */
    selfScrolling?: boolean;
    children: React.ReactNode;
}

/**
 * DetailPanel
 *
 * Responsive panel for displaying stop and vehicle details.
 * Uses a sidebar (Sheet) on desktop; on mobile, the one bottom sheet that also holds the home content.
 */
export const DetailPanel = memo(({ isOpen, onClose, onBack, title, id, platformCode, subHeader, actions, fitsContent, collapseRequest, floating, homeHeader, toolbar, home, minSnap = 'half', selfScrolling, children }: DetailPanelProps) => {
    const { folded: isToolbarFolded, onScroll: onPanelScroll } = useToolbarFold(id ?? 'panel');
    const isMobile = useIsMobile();
    const { t } = useTranslation();

    // Another card unmounts what had focus. It goes to the card's title, or on a board to the trip just left.
    const titleRef = useRef<HTMLHeadingElement>(null);
    const cardKey = isOpen ? id ?? 'panel' : null;
    const prevCardKey = useRef(cardKey);
    useEffect(() => {
        const left = prevCardKey.current;
        prevCardKey.current = cardKey;
        if (cardKey === null || cardKey === left) return;
        // The title outlives the card, so focus still on it is as lost as focus on nothing.
        if (document.activeElement !== document.body && document.activeElement !== titleRef.current) return;
        const row = left && document.querySelector<HTMLElement>(`[data-testid="departure-item-${CSS.escape(left)}"]`);
        (row || titleRef.current)?.focus({ preventScroll: true });
    }, [cardKey]);

    const panelRef = useRef<HTMLDivElement>(null);
    /** An Escape pressed outside this panel closes the map options over the map first; both hear it, in either order. */
    const isForMapOptions = ({ reason, event }: DialogRootChangeEventDetails): boolean =>
        reason === 'escape-key' && !panelRef.current?.contains(event.target as Node) && (event.defaultPrevented || useUiStore.getState().isMapOptionsOpen);

    const backButton = onBack && (
        <Button
            variant="secondary"
            size="icon-xs"
            onClick={onBack}
            aria-label={t('common.back')}
            className="shrink-0 text-muted-foreground"
        >
            <ChevronLeft strokeWidth={2.5} className="size-4" />
        </Button>
    );

    const platformBadge = platformCode && (
        <PlatformCircle code={platformCode} size="title" />
    );

    const titleText = typeof title === 'string' ? <span className="block min-w-0 truncate">{title}</span> : title;

    const titleElement = isMobile ? (
        <DrawerTitle ref={titleRef} tabIndex={-1} className="min-w-0 flex-1 type-title text-foreground focus-visible:ring-0">
            {titleText}
        </DrawerTitle>
    ) : (
        <SheetTitle ref={titleRef} tabIndex={-1} className="min-w-0 flex-1 type-title text-foreground text-left focus-visible:ring-0">
            {titleText}
        </SheetTitle>
    );

    const closeButton = (
        <Button
            variant="secondary"
            size="icon-xs"
            onClick={onClose}
            aria-label={t('common.close')}
            data-testid="detail-panel-close"
            className="shrink-0 text-muted-foreground"
        >
            <CloseIcon />
        </Button>
    );

    const headerContent = (
        <div className={cn("flex w-full items-center justify-between gap-2.5", isMobile ? "pt-1.5 pb-3.5" : "pt-2")}>
            <div className="flex gap-2.5 min-w-0 flex-1 items-center">
                {backButton}
                {platformBadge}
                {titleElement}
            </div>
            {actions && <div className="flex shrink-0 items-center">{actions}</div>}
            {closeButton}
        </div>
    );

    if (isMobile) {
        return (
            <MobileSheet
                isOpen={isOpen}
                cardKey={cardKey}
                minSnap={minSnap}
                fitsContent={fitsContent}
                collapseRequest={collapseRequest}
                header={headerContent}
                subHeader={subHeader}
                selfScrolling={selfScrolling}
                homeHeader={homeHeader}
                toolbar={toolbar}
                home={home}
                floating={floating}
                onDismiss={onClose}
                onEscape={onBack ?? onClose}
            >
                {children}
            </MobileSheet>
        );
    }

    return (
        <Sheet
            open={isOpen}
            onOpenChange={(open: boolean, details: DialogRootChangeEventDetails) => {
                // Only Escape gets here, and it steps back like the back button; the close button closes it all: pointer dismissal is disabled, so outside-press and focus-out are ignored.
                if (!open && details.reason !== 'outside-press' && details.reason !== 'focus-out' && !isForMapOptions(details)) {
                    (onBack ?? onClose)();
                }
            }}
            modal={false}
            disablePointerDismissal={true}
        >
            <SheetContent
                ref={panelRef}
                side="left"
                variant="glassy"
                showCloseButton={false}
                hideOverlay={true}
                className="z-1000 data-[side=left]:w-(--sidebar-width) data-[side=left]:sm:max-w-(--sidebar-width) top-(--chrome-top)! left-(--sidebar-inset)! bottom-(--sidebar-inset)! h-[calc(100dvh-var(--chrome-top)-var(--sidebar-inset))]! p-0 gap-2 flex flex-col outline-none rounded-sheet text-foreground"
                aria-describedby={undefined}
                // The panel sits beside the map, not over it: focusing its first button would also pop that button's tooltip.
                initialFocus={false}
                data-testid="detail-panel"
            >
                {/* Clips the content to the rounded panel; the resize handle outside it reaches past the edge. */}
                <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-hidden rounded-[inherit]">
                    <div className="shrink-0 flex flex-col">
                        <div className="px-6 pt-4.5 pb-3.5">
                            {headerContent}
                        </div>
                        {subHeader && (
                            <div className="w-full">
                                {subHeader}
                            </div>
                        )}
                    </div>
                    <ScrollArea className="flex-1 min-h-0" viewportClassName={cn(toolbar && "scroll-edge-toolbar")} onViewportScroll={toolbar ? onPanelScroll : undefined}>
                        <div className={cn("px-(--panel-gutter)", toolbar ? "pb-20" : "pb-6")}>{children}</div>
                    </ScrollArea>
                </div>
                {toolbar?.(isToolbarFolded)}
                <SidebarResizeHandle />
            </SheetContent>
        </Sheet>
    );
});

DetailPanel.displayName = 'DetailPanel';
