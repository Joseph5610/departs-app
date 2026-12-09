import { Fragment } from 'react';
import { useTranslation } from 'react-i18next';
import { safeHexColor } from '@/lib/color';
import { useCityConfig } from '@/hooks/data/useCities';
import { useOpenStop } from '@/hooks/features/useOpenStop';
import { useOpenTrip } from '@/hooks/features/useOpenTrip';
import { boardingPlace, departureKey, type DirectionDepartures, type HomeFavoriteStop } from '@/domain/departures';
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
    /** The departures it shows, under their directions. */
    directions: DirectionDepartures[];
    /** No departures have arrived yet. */
    isWaiting: boolean;
}

/** A favourite on the home sheet: the stop's header, which opens its board, over its next departures as board rows. */
export const HomeFavoriteCard = ({ row: { stop, lines }, directions, isWaiting }: HomeFavoriteCardProps) => {
    const { t } = useTranslation();
    const { timezone } = useCityConfig();
    const openStop = useOpenStop();
    const openTrip = useOpenTrip();

    return (
        <Card size="none" className="w-full gap-0 px-3.5 pt-3" data-testid={`favorite-mini-stop-${stop?.id ?? 'unknown'}`}>
            <StopGlanceHeader
                stop={stop}
                withDistance={false}
                onOpen={stop && (() => openStop(stop.id, { pos: stop.pos, line: lines?.length === 1 ? lines[0].line : undefined }))}
            />
            {isWaiting || directions.length === 0 ? (
                <BoardStatusRow isLoading={isWaiting}>{t('map.departures.noUpcoming')}</BoardStatusRow>
            ) : directions.flatMap(({ line, headsign, departures }) => {
                const routeColor = safeHexColor(lineColorAt(stop, line, departures[0])) || FALLBACK_ROUTE_COLOR;
                if (departures.length === 0) return [<IdleLineRow key={`${line}|${headsign}`} line={line} headsign={headsign} routeColor={routeColor} />];
                return departures.map(dep => (
                    <NextDepartureRow
                        key={departureKey(dep)}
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
                ));
            }).map((row, idx) => <Fragment key={row.key}>{idx > 0 && <RowSeparator />}{row}</Fragment>)}
        </Card>
    );
};
