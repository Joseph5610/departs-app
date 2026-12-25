import { memo } from 'react';
import { useTranslation } from 'react-i18next';
import { cn } from '@/lib/cn';
import { Button } from '@/components/ui/button';
import { boardingPlace, departureKey, lineCityOf, visibleInGroup } from '@/domain/departures';
import { useTripMark } from '@/hooks/derived/useTripMark';
import { MyTripChip } from './MyTripChip';
import { useDepartureTap } from '@/hooks/features/useTapClick';
import { usePinLine } from '@/hooks/features/usePinLine';
import { useOpenedCity } from '@/hooks/useOpenedCity';
import type { Departure, DepartureClickHandler } from '@/types';
import { DepartureChip } from './DepartureChip';
import { NextDepartureRow } from './NextDepartureRow';
import { Amenities, ExpectedTime, LiveCountdown, MARKED_BACKDROP, TripNotes } from './DepartureParts';
import { RowSeparator } from './RowSeparator';
import { BoardSection } from './BoardRow';
import { Pressable } from '@/components/Pressable';
import { ExpandChevron } from '@/components/Chevrons';

const NO_BOARDING_PLACE = { track: null, platform: null };

interface DirectionRowProps {
    groupId: string;
    line: string;
    headsign: string;
    /** This direction's departures, soonest first. */
    departures: Departure[];
    routeColor: string;
    /** Opens a new line on the board; a line's further directions follow without a divider or badge. */
    startsLine: boolean;
    isFirst: boolean;
    isExpanded: boolean;
    isFiltered: boolean;
    /** Without it the direction shows only its visible departures, with no way to expand. */
    onToggleGroup?: (groupId: string) => void;
    boardStopId: string;
    /** The row sits in a platform section, which names the platform, so the row does not. */
    inPlatformSection?: boolean;
    timeZone: string;
    highlightedTripId: string | null;
    onDepartureClick: DepartureClickHandler;
    /** The board's own network where it shares it with a neighbour, named under its own lines. */
    ownNetwork?: string;
    /** The neighbouring network running the line too, named with its own. */
    sharedNetwork?: string;
    /** False where every row is pinned (favourites), so the star says nothing. */
    marksPinned?: boolean;
}

/**
 * DirectionRow
 *
 * One line and headsign on the departure board: the next departure with its live countdown, delay and
 * expected time, then the later departures as chips, or all of them as rows once expanded.
 */
export const DirectionRow = memo(({
    groupId, line, headsign, departures, routeColor, startsLine, isFirst,
    isExpanded, isFiltered, onToggleGroup, boardStopId, inPlatformSection, timeZone, highlightedTripId, onDepartureClick, ownNetwork, sharedNetwork, marksPinned,
}: DirectionRowProps) => {
    const { t } = useTranslation();
    const pin = usePinLine(useOpenedCity(), boardStopId, line, headsign);
    const { visible, hiddenCount, hasMore: canExpand } = visibleInGroup(departures, isExpanded, isFiltered);
    const hasMore = canExpand && !!onToggleGroup;
    const [next, ...later] = visible;
    const showsList = isExpanded || isFiltered;
    const showsChips = !showsList && later.length > 0;
    const showsRows = showsList && later.length > 0;

    return (
        <>
        {startsLine && !isFirst && <RowSeparator />}
        <BoardSection continuesLine={!startsLine}>
            <NextDepartureRow
                departure={next}
                line={line}
                headsign={headsign}
                routeColor={routeColor}
                {...(inPlatformSection ? NO_BOARDING_PLACE : boardingPlace(next))}
                timeZone={timeZone}
                isHighlighted={!!next.tripId && next.tripId === highlightedTripId}
                onDepartureClick={onDepartureClick}
                hidesBadge={!startsLine}
                marksPinned={marksPinned}
                later={later}
                network={lineCityOf(next) ?? ownNetwork}
                sharedNetwork={sharedNetwork}
                // A pinned line belongs to the board's own network; a neighbour's line on a shared board is not pinned from it.
                action={next.city ? undefined : { onTrigger: pin.toggle, isActive: pin.isPinned, label: pin.menuLabel, swipeLabel: pin.swipeLabel }}
            >
                {(showsChips || showsRows || hasMore) && (
                    <>
                    {showsRows && (
                        <div className="flex flex-col">
                            {later.map(dep => (
                                <TripRow
                                    key={departureKey(dep)}
                                    departure={dep}
                                    timeZone={timeZone}
                                    isHighlighted={!!dep.tripId && dep.tripId === highlightedTripId}
                                    onDepartureClick={onDepartureClick}
                                />
                            ))}
                        </div>
                    )}
                    {(showsChips || hasMore) && (
                        <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                            {showsChips && later.map(dep => (
                                <DepartureChip
                                    key={departureKey(dep)}
                                    departure={dep}
                                    timeZone={timeZone}
                                    isHighlighted={!!dep.tripId && dep.tripId === highlightedTripId}
                                    onDepartureClick={onDepartureClick}
                                />
                            ))}
                            {hasMore && (
                                <Button
                                    variant="pill"
                                    size="chip"
                                    onClick={() => onToggleGroup?.(groupId)}
                                    aria-label={isExpanded ? t('map.departures.showLess') : t('map.departures.moreConnections', { count: hiddenCount })}
                                    aria-expanded={isExpanded}
                                >
                                    {isExpanded ? t('map.departures.showLess') : `+${hiddenCount}`}
                                    <ExpandChevron isOpen={isExpanded} inline />
                                </Button>
                            )}
                        </div>
                    )}
                    </>
                )}
            </NextDepartureRow>
        </BoardSection>
        </>
    );
});

DirectionRow.displayName = 'DirectionRow';

interface TripRowProps {
    departure: Departure;
    timeZone: string;
    isHighlighted: boolean;
    onDepartureClick: DepartureClickHandler;
}

/** A later departure in an expanded direction, laid out like the next one: its time and amenities, then the live countdown. */
const TripRow = memo(({ departure: dep, timeZone, isHighlighted, onDepartureClick }: TripRowProps) => {
    const mark = useTripMark(dep.tripId, isHighlighted);
    const tap = useDepartureTap(dep, onDepartureClick);

    return (
        <Pressable
            {...tap}
            data-departure={departureKey(dep)}
            data-testid={`departure-item-${dep.tripId}`}
            className={cn(
                "grid w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 py-2 text-left",
                "row-hover-nested",
                mark && MARKED_BACKDROP
            )}
        >
            <span className="flex min-w-0 items-center gap-3 type-meta text-muted-foreground">
                <ExpectedTime departure={dep} timeZone={timeZone} />
                <MyTripChip departure={dep} markOnly />
                <Amenities departure={dep} />
            </span>
            <LiveCountdown departure={dep} size="md" />
            <TripNotes departure={dep} mark={mark} className="col-span-2" />
        </Pressable>
    );
});

TripRow.displayName = 'TripRow';
