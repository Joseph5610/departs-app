import type React from 'react';
import { activateOnKey } from '@/lib/keyboard';
import { memo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { networkLabelOf } from '@/domain/cities';
import { Badge } from '@/components/ui/badge';
import { departureKey } from '@/domain/departures';
import { cn } from '@/lib/cn';
import { InterchangeBadges } from '@/components/InterchangeBadges';
import { LineBadge } from '@/components/LineBadge';
import { useInterchanges } from '@/hooks/derived/useInterchanges';
import { useTripMark } from '@/hooks/derived/useTripMark';
import { useDepartureTap } from '@/hooks/features/useTapClick';
import type { Departure, DepartureClickHandler } from '@/types';
import { BoardRow, RowHeadsign, RowTimeLine, type RowAction } from './BoardRow';
import { Amenities, ExpectedTime, LiveCountdown, MARKED_BACKDROP, TripNotes } from './DepartureParts';
import { MyTripChip } from './MyTripChip';
import { useMyTripEntry } from '@/hooks/features/useMyTripEntry';

interface NextDepartureRowProps {
    departure: Departure;
    line: string;
    headsign: string;
    routeColor: string;
    /** The metro track, shown with the departure time like a train platform. */
    track: string | null;
    /** The train platform, shown with the departure time. */
    platform: string | null;
    timeZone: string;
    isHighlighted: boolean;
    onDepartureClick: DepartureClickHandler;
    /** A line's further direction leaves the badge to the row above, so the line reads as one group. */
    hidesBadge?: boolean;
    /** What swiping the row or right-clicking it does; its being active stars the headsign. */
    action?: RowAction;
    /** False where every row is pinned (favourites), so the star says nothing. */
    marksPinned?: boolean;
    /** The later departures shown in `children`, each marked `data-departure`: the menu and swipe take the one pressed. */
    later?: Departure[];
    /** Content under the row in the headsign column, e.g. the later departures. */
    children?: React.ReactNode;
    /** Overrides the row's test id, `departure-item-<tripId>` by default. */
    testId?: string;
    /** The line's network, named under its badge on a board two networks share. */
    network?: string;
    /** The other network running the line too, named under `network`. */
    sharedNetwork?: string;
    /** A row of fixed height for cards side by side: the headsign on one line, no notes, and no swipe, which the cards' carousel owns. */
    isGlance?: boolean;
}

/**
 * A departure as the lead row of a direction: badge, headsign and live countdown, then its departure time,
 * amenities and notes. A div with the button role, as a button's inner box breaks the row's subgrid.
 */
export const NextDepartureRow = memo(({
    departure: dep, line, headsign, routeColor, track, platform, timeZone, isHighlighted, onDepartureClick, hidesBadge, action, marksPinned = true, later, children, testId, network, sharedNetwork, isGlance = false,
}: NextDepartureRowProps) => {
    const { t } = useTranslation();
    const { forHeadsign } = useInterchanges();
    const mark = useTripMark(dep.tripId, isHighlighted);
    const tap = useDepartureTap(dep, onDepartureClick);
    // The departure itself, not its key: the board may refresh while the menu is open.
    const [pressed, setPressed] = useState<Departure | null>(null);
    const trip = useMyTripEntry(pressed ?? dep);

    return (
        <BoardRow
            role="button"
            tabIndex={0}
            {...tap}
            onKeyDown={activateOnKey}
            data-testid={testId ?? `departure-item-${dep.tripId}`}
            action={action}
            tripAction={trip && !isGlance ? { onTrigger: trip.open, label: trip.label, swipeLabel: trip.swipeLabel, isActive: trip.isSet } : undefined}
            below={children}
            onPressDeparture={later && (key => setPressed(later.find(d => departureKey(d) === key) ?? dep))}
            className={cn(
                "row-hover-board",
                // The trip's own chip marks the user's trip on the lead row, so it skips the backdrop.
                mark && mark !== 'riding' && MARKED_BACKDROP
            )}
        >
            {!hidesBadge && (
                <span className={cn("row-span-2 flex flex-col gap-1", network ? "items-center" : "items-start justify-self-start", sharedNetwork && "-mb-2")}>
                    <LineBadge name={line} routeColor={routeColor} size="lg" />
                    {network && [network, sharedNetwork].map(slug => slug && (
                        <span key={slug} className="whitespace-nowrap type-badge leading-none text-muted-foreground">{networkLabelOf(slug)}</span>
                    ))}
                </span>
            )}
            <RowHeadsign headsign={headsign} isPinned={marksPinned && action?.isActive} isSingleLine={isGlance}><InterchangeBadges codes={forHeadsign(dep.headsign, dep.line)} /></RowHeadsign>
            <LiveCountdown departure={dep} size="lg" />

            <RowTimeLine>
                {t('map.departures.departs')}
                <ExpectedTime departure={dep} timeZone={timeZone} />
                {track && <Badge variant="tag">{t('map.departures.trackCode', { code: track })}</Badge>}
                {platform && <Badge variant="tag">{t('map.departures.platformCode', { code: platform })}</Badge>}
                <MyTripChip departure={dep} />
            </RowTimeLine>
            <span className="col-start-3 row-start-2 mt-0.5 flex h-4.5 items-center justify-self-end"><Amenities departure={dep} /></span>

            {!isGlance && <TripNotes departure={dep} mark={mark} className="col-span-2 col-start-2 row-start-3 mt-1" />}
        </BoardRow>
    );
});

NextDepartureRow.displayName = 'NextDepartureRow';
