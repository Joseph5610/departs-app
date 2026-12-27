import type React from 'react';
import { useTranslation } from 'react-i18next';
import { CloseIcon } from '@/components/CloseIcon';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTitle } from '@/components/ui/popover';
import { ScrollArea } from '@/components/ui/scroll-area';
import { useIsPanelRoute } from '@/hooks/useIsPanelRoute';
import { cn } from '@/lib/cn';
import { useUiStore } from '@/state/uiStore';
import { MapOptions } from './MapOptions';
import { ResetButton } from './ResetButton';

/** The desktop's map panel beside the map controls (`anchor`); it stays open while the map is moved, so each change shows at once. */
export const MapOptionsPopover = ({ anchor }: { anchor: React.RefObject<HTMLElement | null> }) => {
    const { t } = useTranslation();
    const isOpen = useUiStore(s => s.isMapOptionsOpen);
    const { setIsMapOptionsOpen } = useUiStore(s => s.actions);
    const isPanelOpen = useIsPanelRoute();

    return (
        <Popover
            open={isOpen}
            onOpenChange={(open, { reason, event }) => {
                if (reason === 'outside-press' || reason === 'focus-out') return;
                // The detail panel hears the same Escape, and stays when it is spent here.
                if (reason === 'escape-key') event.preventDefault();
                setIsMapOptionsOpen(open);
            }}
        >
            <PopoverContent
                anchor={anchor}
                layer="map"
                side="left"
                align="start"
                sideOffset={12}
                // As narrow as the map beside the sidebar, less the controls (5.5rem), but never under 17rem: then it covers the sidebar's edge.
                className={cn(
                    "max-h-(--available-height) w-[clamp(17rem,100vw-var(--map-left)-5.5rem,22rem)] gap-3 rounded-sheet p-0 [--map-left:0px] [--panel-gutter:1.25rem]",
                    isPanelOpen && "[--map-left:calc(var(--sidebar-width)+var(--sidebar-inset))]"
                )}
                data-testid="map-options-content"
            >
                <div className="flex shrink-0 items-center gap-2 px-(--panel-gutter) pt-5">
                    <PopoverTitle className="min-w-0 flex-1 type-title text-foreground">{t('mapOptions.title')}</PopoverTitle>
                    <ResetButton />
                    <Button variant="secondary" size="icon-xs" onClick={() => setIsMapOptionsOpen(false)} aria-label={t('common.close')} className="shrink-0 text-muted-foreground">
                        <CloseIcon />
                    </Button>
                </div>
                {/* The panel has only a greatest height, so the viewport fits it by shrinking, not by its own `size-full`. */}
                <ScrollArea className="flex min-h-0 flex-1 flex-col px-(--panel-gutter)">
                    <MapOptions />
                </ScrollArea>
            </PopoverContent>
        </Popover>
    );
};
