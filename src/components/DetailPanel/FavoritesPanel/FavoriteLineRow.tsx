import { useMemo } from 'react';
import { safeHexColor } from '@/lib/color';
import { nextDeparturesOf } from '@/domain/departures';
import { lineColorAt } from '@/domain/stops';
import { useCityConfig } from '@/hooks/data/useCities';
import { usePinLine } from '@/hooks/features/usePinLine';
import { useOpenTrip } from '@/hooks/features/useOpenTrip';
import { DEPARTURES_CONFIG } from '@/config/transit';
import { FALLBACK_ROUTE_COLOR } from '@/config/ui';
import { DirectionRow } from '@/components/DetailPanel/DepartureBoard/DirectionRow';
import { RowSeparator } from '@/components/DetailPanel/DepartureBoard/RowSeparator';
import { BoardSection } from '@/components/DetailPanel/DepartureBoard/BoardRow';
import { IdleLineRow } from '@/components/DetailPanel/DepartureBoard/IdleLineRow';
import type { BoardStop, FavoriteLine, Departure } from '@/types';

interface FavoriteLineRowProps {
    favorite: FavoriteLine;
    stop: BoardStop | undefined;
    departures: Departure[];
    isFirst: boolean;
}

/** A pinned line and direction at one stop, laid out like its row on the stop's board. */
export const FavoriteLineRow = ({ favorite, stop, departures, isFirst }: FavoriteLineRowProps) => {
    const { timezone } = useCityConfig();
    const pin = usePinLine(favorite.city, favorite.stopId, favorite.line, favorite.headsign);

    const next = useMemo(
        () => nextDeparturesOf(departures, favorite.line, favorite.headsign, DEPARTURES_CONFIG.VISIBLE_PER_GROUP),
        [departures, favorite.line, favorite.headsign],
    );
    const routeColor = safeHexColor(lineColorAt(stop, favorite.line, next[0])) || FALLBACK_ROUTE_COLOR;

    const openTrip = useOpenTrip(favorite.city);

    if (next.length === 0) {
        return (
            <>
            {!isFirst && <RowSeparator />}
            <BoardSection>
                <IdleLineRow line={favorite.line} headsign={favorite.headsign} routeColor={routeColor} action={{ onTrigger: pin.toggle, isActive: pin.isPinned, label: pin.menuLabel, swipeLabel: pin.swipeLabel }} />
            </BoardSection>
            </>
        );
    }

    return (
        <DirectionRow
            groupId={`${favorite.stopId}|${favorite.line}|${favorite.headsign}`}
            line={favorite.line}
            headsign={favorite.headsign}
            departures={next}
            routeColor={routeColor}
            startsLine={true}
            isFirst={isFirst}
            isExpanded={false}
            isFiltered={false}
            boardStopId={favorite.stopId}
            timeZone={timezone}
            highlightedTripId={null}
            onDepartureClick={openTrip}
            marksPinned={false}
        />
    );
};

