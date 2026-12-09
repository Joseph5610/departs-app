import { Fragment } from 'react';
import { useTranslation } from 'react-i18next';
import { safeHexColor } from '@/lib/color';
import { useCityConfig } from '@/hooks/data/useCities';
import { useOpenStop } from '@/hooks/features/useOpenStop';
import { useOpenTrip } from '@/hooks/features/useOpenTrip';
import { boardingPlace, type DirectionDepartures, type HomeFavoriteStop } from '@/domain/departures';
import { lineColorAt } from '@/domain/stops';
import { FALLBACK_ROUTE_COLOR } from '@/config/ui';
import { Card } from '@/components/ui/card';
import { RowSeparator } from '@/components/DetailPanel/DepartureBoard/RowSeparator';
import { NextDepartureRow } from '@/components/DetailPanel/DepartureBoard/NextDepartureRow';
import { BoardStatusRow } from '@/components/DetailPanel/DepartureBoard/BoardRow';
import { IdleLineRow } from '@/components/DetailPanel/DepartureBoard/IdleLineRow';
import { StopGlanceHeader } from '@/components/StopGlance/StopGlanceHeader';
import type { StopGlance } from '@/types';

interface HomeFavoriteCardProps {
    row: HomeFavoriteStop<StopGlance>;
    /** Each direction it shows, by its next departure. */
    directions: DirectionDepartures[];
    /** No departures have arrived yet. */
    isWaiting: boolean;
}

/** A favourite on the home sheet: the stop's header, which opens its board, over the next departure of each direction as board rows. */
export const HomeFavoriteCard = ({ row: { stop, lines }, directions, isWaiting }: HomeFavoriteCardProps) => {
    const { t } = useTranslation();
    const { timezone } = useCityConfig();
    const openStop = useOpenStop();
    const openTrip = useOpenTrip();

    return (
        <Card size="none" className="gap-0 px-3.5 pt-3" data-testid={`favorite-mini-stop-${stop?.id ?? 'unknown'}`}>
            <StopGlanceHeader
                stop={stop}
                withDistance={false}
                onOpen={stop && (() => openStop(stop.id, { pos: stop.pos, line: lines?.length === 1 ? lines[0].line : undefined }))}
            />
            {isWaiting || directions.length === 0 ? (
                <BoardStatusRow isLoading={isWaiting}>{t('map.departures.noUpcoming')}</BoardStatusRow>
            ) : directions.map(({ line, headsign, departures: [dep] }, idx) => {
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
                        ) : <IdleLineRow line={line} headsign={headsign} routeColor={routeColor} />}
                    </Fragment>
                );
            })}
        </Card>
    );
};
