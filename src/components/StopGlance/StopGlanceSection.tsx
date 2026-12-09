import { Fragment } from 'react';
import { useTranslation } from 'react-i18next';
import { cn } from '@/lib/cn';
import { safeHexColor } from '@/lib/color';
import { useCityConfig } from '@/hooks/data/useCities';
import { boardingPlace, departureKey } from '@/domain/departures';
import { lineColorAt } from '@/domain/stops';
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
    /** Its next departures to list, soonest first. */
    next: Departure[];
    isError: boolean;
}

/** A pinned stop: its header opens the board, and its next departures follow as board rows. */
export const StopGlanceSection = ({ stop, next, isError }: StopGlanceSectionProps) => {
    const { t } = useTranslation();
    const { timezone } = useCityConfig();
    const openStop = useOpenStop();

    const openBoard = () => openStop(stop.id, { pos: stop.pos });
    const openTrip = useOpenTrip();

    const status = isError ? t('errors.generic') : next.length === 0 ? t('map.departures.noUpcoming') : null;

    return (
        <section className="flex flex-col gap-2">
            <StopGlanceHeader stop={stop} onOpen={openBoard} />

            <Card size="none" className="px-3.5">
                {status ? (
                    <BoardStatusRow className={cn(isError && "text-destructive")}>{status}</BoardStatusRow>
                ) : next.map((dep, idx) => (
                    <Fragment key={departureKey(dep)}>
                        {idx > 0 && <RowSeparator />}
                        <NextDepartureRow
                            departure={dep}
                            line={String(dep.line)}
                            headsign={dep.headsign}
                            routeColor={safeHexColor(lineColorAt(stop, String(dep.line), dep)) || FALLBACK_ROUTE_COLOR}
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
