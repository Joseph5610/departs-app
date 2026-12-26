import type React from 'react';
import { cn } from '@/lib/cn';

interface ChipStripProps {
    /** Runs the row to the panel's edges past the gutter. */
    bleed?: boolean;
    /** On a desktop, where a mouse cannot swipe the row, wraps the chips onto more lines instead. */
    wrapsOnDesktop?: boolean;
    children: React.ReactNode;
}

/** A row of chips scrolling sideways, fading out at its right edge. */
export const ChipStrip = ({ bleed = false, wrapsOnDesktop = false, children }: ChipStripProps) => (
    <div className={cn("-my-2 overflow-x-auto py-2.5 no-scrollbar fade-end", bleed && "-mx-(--panel-gutter) px-(--panel-gutter)", wrapsOnDesktop && "md:mx-0 md:overflow-visible md:px-0 md:mask-none")}>
        <div className={cn("flex w-max items-center gap-1.5", wrapsOnDesktop && "md:w-auto md:flex-wrap md:gap-y-2")}>
            {children}
            <div className={cn("h-1 w-6 shrink-0", wrapsOnDesktop && "md:hidden")} aria-hidden="true" />
        </div>
    </div>
);
