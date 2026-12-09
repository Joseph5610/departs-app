import { Fragment, useCallback, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { navigate } from '@/lib/history';
import { paths } from '@/lib/routes';
import { safeHexColor } from '@/lib/color';
import { usePreferencesStore } from '@/state/preferencesStore';
import { useCityConfig } from '@/hooks/data/useCities';
import { useOpenStop } from '@/hooks/features/useOpenStop';
import { boardingPlace, nextByDirection } from '@/domain/departures';
import { lineColorAt } from '@/domain/stops';
import { DEPARTURES_CONFIG } from '@/config/transit';
import { FALLBACK_ROUTE_COLOR } from '@/config/ui';
import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { LineBadge } from '@/components/LineBadge';
import { RowSeparator } from '@/components/DetailPanel/DepartureBoard/RowSeparator';
import { NextDepartureRow } from '@/components/DetailPanel/DepartureBoard/NextDepartureRow';
import { BoardRow, RowHeadsign, RowTimeLine } from '@/components/DetailPanel/DepartureBoard/BoardRow';
import { FavoriteStopHeader } from '@/components/DetailPanel/FavoritesPanel/FavoriteStopHeader';
import type { Departure, DepartureClickHandler, FavoriteLine, StopGlance } from '@/types';

interface HomeFavoriteCardProps {
    stop: StopGlance;
    /** The pinned lines it is listed for, or null for a pinned stop, which shows what leaves soonest. */
    lines: FavoriteLine[] | null;
    departures: Departure[];
    isLoading: boolean;
}

/** A favourite in the home sheet's carousel: the stop's header, which opens its board, over the next departure of each direction as board rows. */
export const HomeFavoriteCard = ({ stop, lines, departures, isLoading }: HomeFavoriteCardProps) => {
    const { t } = useTranslation();
    const { timezone } = useCityConfig();
    const openStop = useOpenStop();
    const selectedCity = usePreferencesStore(s => s.selectedCity);
    const rows = useMemo(() => nextByDirection(departures, lines, DEPARTURES_CONFIG.HOME_CARD_DIRECTIONS, 1), [departures, lines]);
    const openTrip = useCallback<DepartureClickHandler>(
        (tripId, vehicleId) => navigate(paths.trip(selectedCity, tripId, vehicleId)),
        [selectedCity],
    );

    return (
        <Card size="none" className="w-full gap-0 px-3.5 pt-3" data-testid={`favorite-mini-stop-${stop.id}`}>
            <FavoriteStopHeader stop={stop} withDistance={false} onOpen={() => openStop(stop.id, { pos: stop.pos, line: lines?.length === 1 ? lines[0].line : undefined })} />
            {isLoading && departures.length === 0 ? (
                <BoardRow><RowTimeLine className="row-start-1 mt-0"><Skeleton className="h-4 w-40" /></RowTimeLine></BoardRow>
            ) : rows.length === 0 ? (
                <BoardRow><RowTimeLine className="row-start-1 mt-0">{t('map.departures.noUpcoming')}</RowTimeLine></BoardRow>
            ) : rows.map(({ line, headsign, departures: [dep] }, idx) => {
                const routeColor = safeHexColor(lineColorAt(stop, line, dep)) || FALLBACK_ROUTE_COLOR;
                return (
                    <Fragment key={`${line}|${headsign}`}>
                        {idx > 0 && <RowSeparator />}
                        {dep ? (
                            <NextDepartureRow
                                departure={dep}
                                line={line}
                                headsign={headsign}
                                routeColor={routeColor}
                                {...boardingPlace(dep)}
                                timeZone={timezone}
                                isHighlighted={false}
                                onDepartureClick={openTrip}
                                marksPinned={false}
                                swipes={false}
                                testId={`favorite-departure-${dep.tripId}`}
                            />
                        ) : (
                            <BoardRow>
                                <LineBadge name={line} routeColor={routeColor} size="lg" className="justify-self-start" />
                                <RowHeadsign headsign={headsign} />
                                <RowTimeLine>{t('map.departures.noUpcoming')}</RowTimeLine>
                            </BoardRow>
                        )}
                    </Fragment>
                );
            })}
        </Card>
    );
};
