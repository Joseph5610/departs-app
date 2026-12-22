import { Fragment } from 'react';
import { useTranslation } from 'react-i18next';
import { cn } from '@/lib/cn';
import { safeHexColor } from '@/lib/color';
import { useCityConfig } from '@/hooks/data/useCities';
import { useOpenStop } from '@/hooks/features/useOpenStop';
import { useOpenTrip } from '@/hooks/features/useOpenTrip';
import { boardingPlace, departureKey, type DirectionDepartures } from '@/domain/departures';
import { lineColorAt } from '@/domain/stops';
import { FALLBACK_ROUTE_COLOR } from '@/config/ui';
import { Card } from '@/components/ui/card';
import { RowSeparator } from '@/components/DetailPanel/DepartureBoard/RowSeparator';
import { NextDepartureRow } from '@/components/DetailPanel/DepartureBoard/NextDepartureRow';
import { BoardStatusRow } from '@/components/DetailPanel/DepartureBoard/BoardRow';
import { IdleLineRow } from '@/components/DetailPanel/DepartureBoard/IdleLineRow';
import { DirectionGlanceRow } from '@/components/DetailPanel/DepartureBoard/DirectionGlanceRow';
import { StopGlanceHeader } from '@/components/StopGlance/StopGlanceHeader';
import type { FavoriteLine, StopGlance } from '@/types';

/** A stop card on the home sheet, favourite or nearby. */
export interface HomeCard {
    key: string;
    /** Undefined for lines pinned at a stop that no longer resolves. */
    stop: StopGlance | undefined;
    /** The pinned lines it is listed for, or null for all the stop's departures. */
    lines: FavoriteLine[] | null;
    /** The departures it shows, under their directions. */
    directions: DirectionDepartures[];
    /** No departures have arrived yet. */
    isWaiting: boolean;
    isError: boolean;
    /**
     * A favourite lists each departure as a board row; a nearby stop, more of a choice, lists more directions
     * one line each, with the walk there in its header.
     */
    kind: 'favorite' | 'nearby';
    testId: string;
}

/** A stop on the home sheet: its header, which opens its board, over its next departures as board rows. */
export const HomeStopCard = ({ stop, lines, directions, isWaiting, isError, kind, testId }: Omit<HomeCard, 'key'>) => {
    const { t } = useTranslation();
    const { timezone } = useCityConfig();
    const openStop = useOpenStop();
    const openTrip = useOpenTrip();

    return (
        <Card size="none" className="@container w-full gap-0 px-3.5 pt-3" data-testid={testId}>
            <StopGlanceHeader
                stop={stop}
                withDistance={kind === 'nearby'}
                onOpen={stop && (() => openStop(stop.id, { pos: stop.pos, line: lines?.length === 1 ? lines[0].line : undefined }))}
            />
            {isWaiting ? (
                <BoardStatusRow isLoading />
            ) : isError || directions.length === 0 ? (
                // No rows to line up with, so the status sits in the middle of the card, which may be stretched to its neighbours' height.
                <p className={cn("flex flex-1 items-center justify-center px-2 pb-3 pt-2 text-center type-meta text-muted-foreground", isError && "text-destructive")}>
                    {isError ? t('errors.generic') : t('map.departures.noUpcoming')}
                </p>
            ) : directions.flatMap(({ line, headsign, departures }) => {
                const routeColor = safeHexColor(lineColorAt(stop, line, departures[0])) || FALLBACK_ROUTE_COLOR;
                if (departures.length === 0) return [<IdleLineRow key={`${line}|${headsign}`} line={line} headsign={headsign} routeColor={routeColor} />];
                if (kind === 'nearby') return [<DirectionGlanceRow key={`${line}|${headsign}`} line={line} headsign={headsign} routeColor={routeColor} departures={departures} onDepartureClick={openTrip} />];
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
                        isGlance
                        testId={`favorite-departure-${dep.tripId}`}
                    />
                ));
            }).map((row, idx) => <Fragment key={row.key}>{idx > 0 && <RowSeparator />}{row}</Fragment>)}
        </Card>
    );
};
