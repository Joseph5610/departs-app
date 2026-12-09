import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { safeHexColor } from '@/lib/color';
import { nextByDirection, type DirectionDepartures } from '@/domain/departures';
import { lineColorAt } from '@/domain/stops';
import { DEPARTURES_CONFIG } from '@/config/transit';
import { FALLBACK_ROUTE_COLOR } from '@/config/ui';
import { Skeleton } from '@/components/ui/skeleton';
import { Pressable } from '@/components/Pressable';
import { LineBadge } from '@/components/LineBadge';
import { MinutesUntil } from '@/components/MinutesUntil';
import { RowChevron } from '@/components/Chevrons';
import { StopLead } from '@/components/DetailPanel/FavoritesPanel/StopLead';
import { useOpenStop } from '@/hooks/features/useOpenStop';
import type { Departure, FavoriteLine, StopGlance } from '@/types';

/** One direction on the card: badge and headsign, the next departure large and the one after under it. */
const DirectionLine = ({ stop, row }: { stop: StopGlance; row: DirectionDepartures }) => {
    const { t } = useTranslation();
    const [next, after] = row.departures;
    return (
        <span className="flex min-h-11 items-center gap-3">
            <span className="flex w-12 shrink-0">
                <LineBadge name={row.line} routeColor={safeHexColor(lineColorAt(stop, row.line, next)) || FALLBACK_ROUTE_COLOR} size="lg" />
            </span>
            <span className="min-w-0 flex-1 truncate type-headsign text-foreground">{row.headsign}</span>
            <span className="flex shrink-0 flex-col items-end tabular-nums">
                {next
                    ? <span className="type-headsign"><MinutesUntil timestamp={next.timestamp} /></span>
                    : <span className="type-meta text-muted-foreground">{t('map.departures.noUpcoming')}</span>}
                {after && <span className="type-meta text-muted-foreground">{t('home.then')} <MinutesUntil timestamp={after.timestamp} tone="muted" /></span>}
            </span>
        </span>
    );
};

const PlaceholderLine = () => (
    <span className="flex min-h-11 items-center gap-3">
        <Skeleton className="h-6 w-12 rounded-badge" />
        <Skeleton className="h-4 flex-1" />
    </span>
);

interface HomeFavoriteCardProps {
    stop: StopGlance;
    /** The pinned lines it is listed for, or null for a pinned stop, which shows what leaves soonest. */
    lines: FavoriteLine[] | null;
    departures: Departure[];
    isLoading: boolean;
}

/** A favourite on the home sheet's carousel: the stop, then its next directions; opens its board. */
export const HomeFavoriteCard = ({ stop, lines, departures, isLoading }: HomeFavoriteCardProps) => {
    const { t } = useTranslation();
    const openStop = useOpenStop();
    const rows = useMemo(
        () => nextByDirection(departures, lines, DEPARTURES_CONFIG.HOME_CARD_DIRECTIONS, DEPARTURES_CONFIG.HOME_CARD_PER_DIRECTION),
        [departures, lines],
    );
    const isWaiting = isLoading && departures.length === 0;

    return (
        <Pressable
            onClick={() => openStop(stop.id, { pos: stop.pos, line: lines?.length === 1 ? lines[0].line : undefined })}
            className="flex w-full flex-col gap-1 rounded-surface bg-fill px-4 pt-3.5 pb-2 text-left"
            data-testid={`favorite-mini-stop-${stop.id}`}
        >
            <span className="flex min-w-0 items-center gap-2 pb-1">
                <StopLead stop={stop} />
                <span className="min-w-0 flex-1 truncate type-section text-foreground">{stop.name}</span>
                <RowChevron />
            </span>
            {isWaiting
                ? <><PlaceholderLine /><PlaceholderLine /></>
                : rows.length === 0
                    ? <span className="flex min-h-11 items-center type-meta text-muted-foreground">{t('map.departures.noUpcoming')}</span>
                    : rows.map(row => <DirectionLine key={`${row.line}|${row.headsign}`} stop={stop} row={row} />)}
        </Pressable>
    );
};
