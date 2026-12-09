import { Fragment, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { cn } from '@/lib/cn';
import { safeHexColor } from '@/lib/color';
import { useCityConfig } from '@/hooks/data/useCities';
import { boardingPlace, departureKey, nextDepartures } from '@/domain/departures';
import { DEPARTURES_CONFIG } from '@/config/transit';
import { FALLBACK_ROUTE_COLOR } from '@/config/ui';
import { Card } from '@/components/ui/card';
import { RowSeparator } from '@/components/DetailPanel/DepartureBoard/RowSeparator';
import { NextDepartureRow } from '@/components/DetailPanel/DepartureBoard/NextDepartureRow';
import { BoardStatusRow } from '@/components/DetailPanel/DepartureBoard/BoardRow';
import type { Departure, StopGlance } from '@/types';
import { useOpenStop } from '@/hooks/features/useOpenStop';
import { useOpenTrip } from '@/hooks/features/useOpenTrip';
import { StopGlanceHeader } from './StopGlanceHeader';

interface StopGlanceSectionProps {
    stop: StopGlance;
    departures: Departure[];
    isError: boolean;
    /** Holds a placeholder row, rather than "nothing coming", until the first departures arrive. */
    isLoading?: boolean;
    testId?: string;
}

/** A stop, pinned or nearby: its header opens the board, and its next departures follow as board rows. */
export const StopGlanceSection = ({ stop, departures, isError, isLoading = false, testId }: StopGlanceSectionProps) => {
    const { t } = useTranslation();
    const { timezone } = useCityConfig();
    const openStop = useOpenStop();

    const next = useMemo(() => nextDepartures(departures, DEPARTURES_CONFIG.FAVORITE_CARD_COUNT), [departures]);

    const openBoard = () => openStop(stop.id, { pos: stop.pos });
    const openTrip = useOpenTrip();

    const status = isError ? t('errors.generic') : next.length === 0 ? t('map.departures.noUpcoming') : null;

    return (
        <section className="flex flex-col gap-2" data-testid={testId}>
            <StopGlanceHeader stop={stop} onOpen={openBoard} />

            <Card size="none" className="px-3.5">
                {(isLoading && next.length === 0) || status ? (
                    <BoardStatusRow isLoading={isLoading && next.length === 0} className={cn(isError && "text-destructive")}>{status}</BoardStatusRow>
                ) : next.map((dep, idx) => (
                    <Fragment key={departureKey(dep)}>
                        {idx > 0 && <RowSeparator />}
                        <NextDepartureRow
                            departure={dep}
                            line={String(dep.line)}
                            headsign={dep.headsign}
                            routeColor={safeHexColor(dep.route_color) || FALLBACK_ROUTE_COLOR}
                            {...boardingPlace(dep)}
                            timeZone={timezone}
                            isHighlighted={false}
                            onDepartureClick={openTrip}
                            testId={`favorite-departure-${dep.tripId}`}
                        />
                    </Fragment>
                ))}
            </Card>
        </section>
    );
};
