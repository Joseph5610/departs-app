import { Fragment, useCallback, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { Star } from 'lucide-react';
import { cn } from '@/lib/cn';
import { navigate } from '@/lib/history';
import { paths } from '@/lib/routes';
import { safeHexColor } from '@/lib/color';
import { usePreferencesStore } from '@/state/preferencesStore';
import { useCityConfig } from '@/hooks/data/useCities';
import { boardingPlace, departureKey, nextDepartures } from '@/domain/departures';
import { DEPARTURES_CONFIG } from '@/config/transit';
import { FALLBACK_ROUTE_COLOR } from '@/config/ui';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { ButtonTooltip } from '@/components/ButtonTooltip';
import { RowSeparator } from '@/components/DetailPanel/DepartureBoard/RowSeparator';
import { NextDepartureRow } from '@/components/DetailPanel/DepartureBoard/NextDepartureRow';
import { BoardRow, RowTimeLine } from '@/components/DetailPanel/DepartureBoard/BoardRow';
import type { BoardStop, Departure, DepartureClickHandler, FavoriteStop } from '@/types';
import { useOpenStop } from '@/hooks/features/useOpenStop';
import { FavoriteStopHeader } from './FavoriteStopHeader';

interface FavoriteStopSectionProps {
    /** The pins that open this stop, all of which unpinning removes. */
    pins: FavoriteStop[];
    stop: BoardStop;
    departures: Departure[];
    isError: boolean;
}

/** A pinned stop: its header opens the board, and its next departures follow as board rows. */
export const FavoriteStopSection = ({ pins, stop, departures, isError }: FavoriteStopSectionProps) => {
    const { t } = useTranslation();
    const { timezone } = useCityConfig();
    const openStop = useOpenStop();
    const { removeFavoriteStops } = usePreferencesStore(s => s.actions);
    const selectedCity = usePreferencesStore(s => s.selectedCity);

    const next = useMemo(() => nextDepartures(departures, DEPARTURES_CONFIG.FAVORITE_CARD_COUNT), [departures]);

    const openBoard = () => openStop(stop.id, { pos: stop.pos });
    const openTrip = useCallback<DepartureClickHandler>(
        (tripId, vehicleId) => navigate(paths.trip(selectedCity, tripId, vehicleId)),
        [selectedCity],
    );

    const status = isError ? t('errors.generic') : next.length === 0 ? t('map.departures.noUpcoming') : null;

    return (
        <section className="flex flex-col gap-2">
            <FavoriteStopHeader
                stop={stop}
                onOpen={openBoard}
                action={(
                    <ButtonTooltip label={t('map.departures.removeFromFavorites')}>
                    <Button
                        variant="ghost"
                        size="icon-xs"
                        onClick={() => removeFavoriteStops(pins)}
                        aria-label={t('map.departures.removeFromFavorites')}
                        className="-mr-2 text-favorite hover:text-favorite-hover focus-visible:ring-2 focus-visible:ring-primary/50"
                    >
                        <Star size={17} fill="currentColor" strokeWidth={1.75} />
                    </Button>
                    </ButtonTooltip>
                )}
            />

            <Card size="none" className="px-3.5">
                {status ? (
                    <BoardRow>
                        <RowTimeLine className={cn("row-start-1 mt-0", isError && "text-destructive")}>{status}</RowTimeLine>
                    </BoardRow>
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
