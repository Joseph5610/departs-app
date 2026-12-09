import { useCallback, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { navigate } from '@/lib/history';
import { paths } from '@/lib/routes';
import { safeHexColor } from '@/lib/color';
import { nextDeparturesOf } from '@/domain/departures';
import { lineColorAt } from '@/domain/stops';
import { useCityConfig } from '@/hooks/data/useCities';
import { usePinLine } from '@/hooks/features/usePinLine';
import { DEPARTURES_CONFIG } from '@/config/transit';
import { FALLBACK_ROUTE_COLOR } from '@/config/ui';
import { LineBadge } from '@/components/LineBadge';
import { DirectionRow } from '@/components/DetailPanel/DepartureBoard/DirectionRow';
import { RowSeparator } from '@/components/DetailPanel/DepartureBoard/RowSeparator';
import { BoardRow, BoardSection, RowHeadsign, RowTimeLine } from '@/components/DetailPanel/DepartureBoard/BoardRow';
import type { BoardStop, FavoriteLine, Departure, DepartureClickHandler } from '@/types';

interface FavoriteLineRowProps {
    favorite: FavoriteLine;
    stop: BoardStop | undefined;
    departures: Departure[];
    isFirst: boolean;
}

/** A pinned line and direction at one stop, laid out like its row on the stop's board. */
export const FavoriteLineRow = ({ favorite, stop, departures, isFirst }: FavoriteLineRowProps) => {
    const { t } = useTranslation();
    const { timezone } = useCityConfig();
    const pin = usePinLine(favorite.stopId, favorite.line, favorite.headsign);

    const next = useMemo(
        () => nextDeparturesOf(departures, favorite.line, favorite.headsign, DEPARTURES_CONFIG.VISIBLE_PER_GROUP),
        [departures, favorite.line, favorite.headsign],
    );
    const routeColor = safeHexColor(lineColorAt(stop, favorite.line, next[0])) || FALLBACK_ROUTE_COLOR;

    const openTrip = useCallback<DepartureClickHandler>(
        (tripId, vehicleId) => navigate(paths.trip(favorite.city, tripId, vehicleId)),
        [favorite.city],
    );

    if (next.length === 0) {
        return (
            <>
            {!isFirst && <RowSeparator />}
            <BoardSection>
                <BoardRow action={{ onTrigger: pin.toggle, isActive: pin.isPinned, label: pin.label, swipeLabel: pin.swipeLabel }}>
                    <LineBadge name={favorite.line} routeColor={routeColor} size="lg" className="justify-self-start" />
                    <RowHeadsign headsign={favorite.headsign} />
                    <RowTimeLine>{t('map.departures.noUpcoming')}</RowTimeLine>
                </BoardRow>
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

