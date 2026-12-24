import type React from 'react';
import { LogIn, LogOut } from 'lucide-react';
import { cn } from '@/lib/cn';
import { Item } from '@/components/ui/item';
import { RowChevron, ExpandChevron } from '@/components/Chevrons';

/** Which alert of a journey a row is about: boarding (before the trip leaves the user's stop) or exit. */
export type JourneyLeg = 'board' | 'exit';

const LEG_ICONS = { board: LogIn, exit: LogOut } as const;

interface JourneyRowProps {
    leg: JourneyLeg;
    title: string;
    /** What is set, or what to do, under the title. */
    summary?: string;
    /** What the row is, over the title. */
    kicker?: React.ReactNode;
    /** Shown at the row's end, such as the stop's time and alert. */
    aside?: React.ReactNode;
    onClick: () => void;
    /** `toggle`: the row opens content under it (`isOpen`); `open`: it leads elsewhere; `static`: it only states a fact. */
    kind: 'toggle' | 'open' | 'static';
    isOpen?: boolean;
    /** `compact`: a small icon and tight lines, for the trip's summary card; the sheet's rows carry an icon badge. */
    density?: 'comfortable' | 'compact';
}

/** One alert of the user's journey, in the journey sheet and the trip's summary card. */
export const JourneyRow = ({ leg, title, summary, kicker, aside, onClick, kind, isOpen = false, density = 'comfortable' }: JourneyRowProps) => {
    const Icon = LEG_ICONS[leg];
    const isCompact = density === 'compact';
    const className = cn("min-w-0 flex-1", !isCompact && "min-h-14");
    const content = (
        <>
            <Icon size={20} strokeWidth={1.75} className="shrink-0 text-tint-mint" />
            <span className="flex min-w-0 flex-1 flex-col">
                {kicker && <span className="truncate type-note text-muted-foreground">{kicker}</span>}
                <span className="truncate type-row">{title}</span>
                {summary && <span className="truncate type-note text-muted-foreground">{summary}</span>}
            </span>
            {aside}
            {kind === 'toggle' && <ExpandChevron isOpen={isOpen} className="text-label-3" />}
            {kind === 'open' && <RowChevron />}
        </>
    );
    return (
        <div className="flex items-center">
            {kind === 'static' ? (
                <Item className={className}>{content}</Item>
            ) : (
                <Item render={<button type="button" onClick={onClick} aria-expanded={kind === 'toggle' ? isOpen : undefined} />} className={className}>
                    {content}
                </Item>
            )}
        </div>
    );
};
