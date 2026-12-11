import { activateOnKey } from '@/lib/keyboard';
import { InterchangeBadges } from '@/components/InterchangeBadges';
import { LineBadge } from '@/components/LineBadge';
import { MinutesUntil } from '@/components/MinutesUntil';
import { useInterchanges } from '@/hooks/derived/useInterchanges';
import { useDepartureTap } from '@/hooks/features/useTapClick';
import type { Departure, DepartureClickHandler } from '@/types';
import { BoardRow, RowHeadsign } from './BoardRow';

interface DirectionGlanceRowProps {
    line: string;
    headsign: string;
    routeColor: string;
    /** Its next departures, soonest first: the first opens on a tap. */
    departures: Departure[];
    onDepartureClick: DepartureClickHandler;
}

/**
 * A direction on one line of a board's grid: badge and headsign, then its next departure's minutes large and the one after
 * muted, the latter only where the nearest `@container` leaves the headsign room.
 */
export const DirectionGlanceRow = ({ line, headsign, routeColor, departures: [next, after], onDepartureClick }: DirectionGlanceRowProps) => {
    const { forHeadsign } = useInterchanges();
    const tap = useDepartureTap(next, onDepartureClick);
    return (
        <BoardRow role="button" tabIndex={0} {...tap} onKeyDown={activateOnKey} className="row-hover-board" data-testid={`glance-departure-${next.tripId}`}>
            <LineBadge name={line} routeColor={routeColor} size="lg" className="justify-self-start" />
            <RowHeadsign headsign={headsign} isSingleLine><InterchangeBadges codes={forHeadsign(next.headsign, next.line)} /></RowHeadsign>
            <span className="flex items-baseline gap-2 justify-self-end tabular-nums">
                <span className="type-section"><MinutesUntil timestamp={next.timestamp} /></span>
                {after && <span className="hidden min-w-12 text-right type-meta @[16rem]:block"><MinutesUntil timestamp={after.timestamp} tone="muted" /></span>}
            </span>
        </BoardRow>
    );
};
