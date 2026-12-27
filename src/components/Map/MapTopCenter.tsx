import { cn } from '@/lib/cn';
import { useUiStore } from '@/state/uiStore';

interface MapTopCenterProps {
    /** The desktop panel is open, so the controls centre on the map beside it. */
    isPanelOpen: boolean;
    children: React.ReactNode;
}

/**
 * The part of the map the desktop panel and the map options leave visible: the controls centred over the map sit in it,
 * so they all slide together, in one transition, when either opens or closes.
 */
export const MapTopCenter = ({ isPanelOpen, children }: MapTopCenterProps) => {
    const isMapOptionsOpen = useUiStore(s => s.isMapOptionsOpen);
    return (
        <div
            className={cn(
                // Follows the panel edge without easing while the user drags it.
                "absolute inset-0 [--map-left:0px] left-(--map-left) pointer-events-none transition-[left,right] duration-300 ease-in-out in-data-sidebar-resizing:transition-none",
                isPanelOpen && "md:[--map-left:calc(var(--sidebar-width)+var(--sidebar-inset))]",
                // Beside the map options (27.5rem with the controls) while at least 26rem of the map is left; in a narrower window they cover it.
                isMapOptionsOpen && "md:right-[clamp(0px,100vw-var(--map-left)-26rem,27.5rem)]"
            )}
        >
            {children}
        </div>
    );
};
