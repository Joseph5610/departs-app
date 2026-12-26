import { useState, useMemo, useCallback, useEffect } from 'react';
import { toast } from 'sonner';
import { useTranslation } from 'react-i18next';
import { UserRound } from 'lucide-react';
import { cn } from '@/lib/cn';
import { SectionHeading } from '@/components/SectionHeading';
import { Button } from '@/components/ui/button';
import { Collapsible, CollapsibleTrigger, CollapsibleContent } from '@/components/ui/collapsible';
import { useSearch } from 'wouter';
import { usePreferencesStore } from '@/state/preferencesStore';
import { useRideStore } from '@/state/rideStore';
import { useMetroExitAdvice } from '@/hooks/derived/useMetroExitAdvice';
import { MyTripCard } from './MyTripCard';
import type { JourneyLeg } from '@/components/JourneyRow';
import { StopTimelineItem } from './StopTimelineItem';
import { boardingAt, exitArrival, followKey, isOnJourney, journeyMark, journeySpan, linkSequence, stopDepartureClock } from '@/domain/rides';
import { stopsLeft } from '@shared/rides';
import { useCityConfig } from '@/hooks/data/useCities';
import { useNowEvery } from '@/hooks/useNow';
import { firstTransferSequence as firstTransfer, hasFullTimetable, lastReportedSequence, lastStopOf, lastZones, splitTimeline, vehicleMarker, zoneChanges } from '@/domain/vehicles';
import { StopConnections, StopContinuation } from './StopTransfers';
import { ZoneHeading } from './ZoneHeading';
import type { TimelineStop, StopTimelineProps } from './types';
import { paths } from '@/lib/routes';
import { navigate } from '@/lib/history';
import { useSelectionStore } from '@/state/selectionStore';
import { useStops } from '@/hooks/data/useStops';
import { usePlaces } from '@/hooks/data/usePlaces';
import { useOpenedCity } from '@/hooks/useOpenedCity';
import { useUiStore } from '@/state/uiStore';
import { MY_TRIP_CONFIG } from '@/config/transit';
import { BOARDABLE_STOP_RADIUS_M } from '@/config/map';
import { boardableStopId, indexBoardable, stopSharedWith } from '@/domain/stops';
import { CloseIcon } from '@/components/CloseIcon';
import { ButtonTooltip } from '@/components/ButtonTooltip';
import { ExpandChevron } from '@/components/Chevrons';
import { networkLabelOf } from '@/domain/cities';
import { TIMELINE_GLIDE } from '@/config/ui';
import { AnimatePresence, motion } from 'framer-motion';

/** The trip's stops on a vertical line, with past stops collapsed behind a toggle. */
export const StopTimeline = ({ stopTimes, joined, routeName, routeType, routeColor, effectiveSequence, statePosition, delay, liveDelay, tripId, vehicleId, hasEnded }: StopTimelineProps) => {
    const { t } = useTranslation();
    const [showPastStops, setShowPastStops] = useState(false);
    const searchString = useSearch();
    const search = new URLSearchParams(searchString);
    const sharedExitParam = search.get('exit');
    const sharedBoardParam = search.get('board');
    const selectedCity = usePreferencesStore(s => s.selectedCity);
    const city = useOpenedCity();
    const myTrip = useRideStore(s => s.trips.find(trip => trip.tripId === tripId) ?? null);
    /** The exit the user picked on this trip; a trip ridden to its end has none (its last stop is still marked as theirs). */
    const rideExitSequence = myTrip && !myTrip.toEnd ? myTrip.exitSequence : null;
    const followedTrip = useRideStore(s => (s.followed?.tripId === tripId ? s.followed : null));
    const unfollowedKey = useRideStore(s => s.unfollowedKey);
    const linkExitSequence = linkSequence(sharedExitParam);
    const linkBoardSequence = linkSequence(sharedBoardParam);
    /** Where a shared trip gets on and off: from the link, else from the trip being followed on this trip. */
    const sharedExitSequence = linkExitSequence ?? (followedTrip && !followedTrip.toEnd ? followedTrip.exitSequence : null);
    const sharedBoardSequence = linkBoardSequence ?? followedTrip?.board?.sequence ?? null;
    const { timezone } = useCityConfig(city);
    const now = useNowEvery(MY_TRIP_CONFIG.CLOCK_MS);
    const { endTrip, follow, unfollow } = useRideStore(s => s.actions);

    const { model } = useStops(city);
    const stationGrid = useMemo(() => indexBoardable(model?.stations ?? [], BOARDABLE_STOP_RADIUS_M), [model]);
    const platformGrid = useMemo(() => indexBoardable(model?.platforms ?? [], BOARDABLE_STOP_RADIUS_M), [model]);
    const { model: joinedModel } = useStops(joined?.city ?? city);
    const joinedStationGrid = useMemo(() => indexBoardable(joinedModel?.stations ?? [], BOARDABLE_STOP_RADIUS_M), [joinedModel]);
    const joinedPlatformGrid = useMemo(() => indexBoardable(joinedModel?.platforms ?? [], BOARDABLE_STOP_RADIUS_M), [joinedModel]);
    const { presetTripHighlight } = useSelectionStore(s => s.actions);
    const { places } = usePlaces(city !== selectedCity);
    /**
     * Opens a timeline stop's board, the selected region's where it stops there too; an arrival-only platform
     * (a terminus) opens its station, see `boardableStopId`.
     */
    const openStop = useCallback((stop: TimelineStop) => {
        if (stop.properties.city) {
            if (joined) presetTripHighlight(joined.tripId);
            return navigate(paths.stop(stop.properties.city, boardableStopId(stop, joinedModel, joinedStationGrid, joinedPlatformGrid)));
        }
        const targetId = boardableStopId(stop, model, stationGrid, platformGrid);
        presetTripHighlight(tripId);
        const ownId = city === selectedCity ? null : stopSharedWith(selectedCity, city, model?.byId.get(targetId), places);
        navigate(ownId ? paths.stop(selectedCity, ownId) : paths.stop(city, targetId));
    }, [presetTripHighlight, tripId, joined, city, selectedCity, places, model, stationGrid, platformGrid, joinedModel, joinedStationGrid, joinedPlatformGrid]);


    const boardingStopId = useSelectionStore(s => (s.boardingStop?.tripId === tripId ? s.boardingStop.stopId : null));
    const { openMyTrip } = useUiStore(s => s.actions);
    const openMyTripSheet = useCallback((section?: JourneyLeg) => {
        openMyTrip({ city, tripId, vehicleId, stopId: myTrip ? myTrip.board?.stopId ?? null : boardingStopId, section });
    }, [myTrip, boardingStopId, openMyTrip, city, tripId, vehicleId]);
    const endMyTrip = useCallback(() => endTrip(tripId), [endTrip, tripId]);

    /** Every stop to draw; the ride and its exit stay among `stopTimes`, the open trip's own. */
    const shownStops = joined?.stops ?? stopTimes;
    const zoneNetworks = useMemo(() => (joined?.hasBothZones ? { own: networkLabelOf(city), twin: networkLabelOf(joined.city) } : null), [joined, city]);

    /** An ended trip has no current or next stop: its whole run shows as past, nothing collapsed. */
    const currentSequence = hasEnded ? null : effectiveSequence;

    const vehicle = useMemo(() => vehicleMarker(shownStops, currentSequence, statePosition), [shownStops, currentSequence, statePosition]);

    /** Only the first upcoming stop with transfers starts expanded, so long lists stay scannable. */
    const firstTransferSequence = useMemo(() => (hasEnded ? null : firstTransfer(shownStops, currentSequence)), [shownStops, currentSequence, hasEnded]);

    const { past: pastStops, upcoming: upcomingStops } = useMemo(() => splitTimeline(shownStops, currentSequence), [shownStops, currentSequence]);
    const pastStopsCount = pastStops.length;
    const pastZones = useMemo(() => zoneChanges(pastStops), [pastStops]);
    // With the past stops folded away, the zones they end in are named again.
    const upcomingZones = useMemo(() => zoneChanges(upcomingStops, showPastStops ? lastZones(pastStops) : null), [upcomingStops, pastStops, showPastStops]);
    /** Above the first stop ahead, outside its row, so it stays while the stops left behind fold away. */
    const firstZones = upcomingStops.length > 0 ? upcomingZones.get(Number(upcomingStops[0].properties.stop_sequence)) : undefined;

    /** The line must stop at the last dot, not run behind that stop's own transfer card. */
    const terminus = useMemo(() => lastStopOf(shownStops), [shownStops]);
    const terminusSequence = terminus ? Number(terminus.properties.stop_sequence) : null;
    const terminusIsPast = hasEnded || terminusSequence !== null && effectiveSequence !== null && terminusSequence < effectiveSequence;
    const lastStop = useMemo(() => lastStopOf(stopTimes), [stopTimes]);
    const lastStopSequence = lastStop ? Number(lastStop.properties.stop_sequence) : null;
    const sharedExit = useMemo(() => (sharedExitSequence !== null ? exitArrival(stopTimes, sharedExitSequence, delay) : null), [stopTimes, sharedExitSequence, delay]);
    const sharedBoard = useMemo(() => (sharedBoardSequence !== null ? boardingAt(stopTimes, sharedBoardSequence, now, timezone) : null), [stopTimes, sharedBoardSequence, now, timezone]);
    const sharedDepart = sharedBoardSequence !== null ? stopDepartureClock(stopTimes, sharedBoardSequence, delay) : null;
    /** The shared trip as followed: to its exit, else to the trip's end. */
    const sharedKeySequence = sharedExitSequence ?? lastStopSequence;
    const isFollowingShared = !!followedTrip && sharedKeySequence !== null && followedTrip.exitSequence === sharedKeySequence;

    const followSharedTrip = useCallback(() => {
        if (sharedKeySequence === null) return;
        follow({
            city, tripId, vehicleId,
            exitSequence: sharedKeySequence,
            exitStopName: sharedExit?.stopName ?? lastStop?.properties.stop_name ?? '',
            toEnd: sharedExitSequence === null,
            board: sharedBoard,
        });
    }, [follow, city, tripId, vehicleId, sharedKeySequence, sharedExit, lastStop, sharedExitSequence, sharedBoard]);

    // A shared link follows its trip on open, unless the user stopped following it or takes this trip themselves.
    // A link naming a stop this trip doesn't have is ignored rather than followed with made-up stops.
    const isLinkValid = (linkExitSequence === null || !!sharedExit) && (linkBoardSequence === null || !!sharedBoard);
    const hasLink = (linkExitSequence !== null || linkBoardSequence !== null) && isLinkValid;
    useEffect(() => {
        if (!hasLink || sharedKeySequence === null || hasEnded || myTrip) return;
        if (unfollowedKey === followKey({ tripId, exitSequence: sharedKeySequence }) || isFollowingShared) return;
        followSharedTrip();
    }, [hasLink, sharedKeySequence, hasEnded, myTrip, unfollowedKey, tripId, isFollowingShared, followSharedTrip]);
    const journey = journeySpan(myTrip, effectiveSequence, sharedExitSequence);
    const rideExit = rideExitSequence !== null ? exitArrival(stopTimes, rideExitSequence, delay) : null;
    const endArrivalTime = myTrip?.toEnd && lastStopSequence !== null ? exitArrival(stopTimes, lastStopSequence, delay)?.time ?? null : null;
    const rideExitStopName = rideExitSequence === null ? null : rideExit?.stopName ?? '';
    const metroExit = useMetroExitAdvice(city, routeType, stopTimes, myTrip?.exitSequence ?? null);
    const rideStopsLeft = useMemo(
        () => (rideExitSequence === null || effectiveSequence === null ? null : stopsLeft(stopTimes, effectiveSequence, rideExitSequence)),
        [stopTimes, effectiveSequence, rideExitSequence],
    );

    const isFullTimetable = hasFullTimetable(stopTimes);
    const reportedSequence = useMemo(() => lastReportedSequence(stopTimes, statePosition), [stopTimes, statePosition]);

    if (!stopTimes.length) return null;

    return (
        <Collapsible open={showPastStops} onOpenChange={setShowPastStops}>
            <div className="flex flex-col gap-3">
                {!hasEnded && (myTrip || isFullTimetable) && (
                    <MyTripCard
                        trip={myTrip}
                        exit={rideExitStopName === null ? null : { stopName: rideExitStopName, stopsLeft: rideStopsLeft, arrivalTime: rideExit?.time ?? null }}
                        lastStop={{ stopName: lastStop?.properties.stop_name ?? '', arrivalTime: endArrivalTime }}
                        metroExit={metroExit}
                        onOpen={openMyTripSheet}
                        onEnd={endMyTrip}
                    />
                )}
                <SectionHeading className="-mb-1">{t('map.vehicleDetails.routeSchedule')}</SectionHeading>
                {!isFullTimetable && (
                    <p className="type-meta text-muted-foreground">{t('map.vehicleDetails.incompleteRoute')}</p>
                )}
                {(sharedExit || sharedBoard) && isLinkValid && !myTrip && (
                    <div className={cn(
                        "flex min-h-12 items-center gap-2 rounded-surface px-3.5 py-2 transition-colors",
                        isFollowingShared ? "bg-selected" : "bg-fill"
                    )}>
                        <UserRound size={20} strokeWidth={1.75} className="text-tint-mint shrink-0" />
                        <span className="flex-1 min-w-0 type-row line-clamp-2">
                            {sharedBoard
                                ? t(sharedExit ? 'share.friendTrip' : 'share.friendFrom', { from: sharedBoard.stopName, depart: sharedDepart ?? '', stop: sharedExit?.stopName })
                                : sharedExit?.time
                                ? t('share.friendExit', { stop: sharedExit.stopName, time: sharedExit.time })
                                : t('share.friendExitNoTime', { stop: sharedExit?.stopName ?? '' })}
                        </span>
                        {isFollowingShared ? (
                            <ButtonTooltip label={t('share.stopWatching')}>
                                <Button variant="secondary" size="icon-xs" onClick={() => unfollow(true)} aria-label={t('share.stopWatching')} className="shrink-0">
                                    <CloseIcon />
                                </Button>
                            </ButtonTooltip>
                        ) : !hasEnded && (
                            <Button
                                variant="secondary"
                                size="sm"
                                onClick={() => {
                                    followSharedTrip();
                                    toast(t('share.watchStarted', { stop: sharedExit?.stopName ?? lastStop?.properties.stop_name ?? '' }));
                                }}
                                className="shrink-0"
                            >
                                {t('share.watch')}
                            </Button>
                        )}
                    </div>
                )}
                <div>
                    <div className="relative -mx-2.5 overflow-hidden! pr-2.5 pl-9.5" style={{ '--line': routeColor }}>
                        <div className="relative">
                        {currentSequence !== null && pastStopsCount > 0 && (
                            <>
                            {/* Both rails meet at the first stop ahead, below its zone heading. */}
                            <div data-testid="timeline-rail-passed" className={cn("absolute top-5.5 -left-4.75 w-1.5 bg-fill-2", firstZones ? "-bottom-12.5" : "-bottom-5")} />
                            <CollapsibleTrigger className="relative flex h-11 w-full cursor-pointer items-center justify-between type-meta font-medium text-muted-foreground outline-none hover:text-foreground focus-visible:underline">
                                <span className="absolute -left-5 size-2 rounded-full bg-label-3" />
                                {t('map.vehicleDetails.pastStops', { count: pastStopsCount })}
                                <ExpandChevron isOpen={showPastStops} />
                            </CollapsibleTrigger>
                            </>
                        )}

                        <CollapsibleContent className="animate-in fade-in-0 slide-in-from-top-1 data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=closed]:slide-out-to-top-1 data-[state=closed]:overflow-hidden data-[state=open]:overflow-visible">
                            {pastStops.map((stop, idx) => (
                                    <StopTimelineItem
                                        key={`past-${stop.properties.stop_sequence ?? idx}`}
                                        stop={stop}
                                        routeName={routeName}
                                        tripId={tripId}
                                        isPast={true}
                                        effectiveSequence={currentSequence}
                                        vehicle={vehicle}
                                        delay={delay}
                                        liveDelay={liveDelay}
                                        isFirstTransfer={false}
                                        isLastStop={false}
                                        zones={pastZones.get(Number(stop.properties.stop_sequence))}
                                        zoneNetworks={zoneNetworks}
                                        exitKind={null}
                                        onOpenStop={openStop}
                                    />
                                ))
                            }
                        </CollapsibleContent>
                        </div>

                        <div className="relative">
                        {isFullTimetable && (
                            <div data-testid="timeline-rail" className={cn("absolute bottom-5 -left-4.75 w-1.5 rounded-full", firstZones ? "top-12.5" : "top-5", hasEnded ? "bg-fill-2" : "bg-(--line)")} />
                        )}
                        {firstZones && <ZoneHeading zones={firstZones} networks={zoneNetworks} />}
                        <AnimatePresence initial={false}>
                        {upcomingStops.map((stop, idx) => (
                            // A stop the vehicle leaves behind folds away instead of jumping the list up.
                            <motion.div key={`future-${stop.properties.stop_sequence ?? idx}`} exit={{ height: 0, opacity: 0, transition: { height: TIMELINE_GLIDE, opacity: { duration: 0.12 } } }}>
                                <StopTimelineItem
                                    stop={stop}
                                    routeName={routeName}
                                    tripId={tripId}
                                    isPast={hasEnded}
                                    effectiveSequence={currentSequence}
                                    vehicle={vehicle}
                                    delay={delay}
                                    liveDelay={liveDelay}
                                    isFirstTransfer={Number(stop.properties.stop_sequence) === firstTransferSequence}
                                    isLastStop={Number(stop.properties.stop_sequence) === terminusSequence}
                                    zones={idx > 0 ? upcomingZones.get(Number(stop.properties.stop_sequence)) : undefined}
                                    zoneNetworks={zoneNetworks}
                                    exitKind={journeyMark(Number(stop.properties.stop_sequence), journey)}
                                    isOnJourney={!hasEnded && isOnJourney(Number(stop.properties.stop_sequence), journey)}
                                    isLastReported={Number(stop.properties.stop_sequence) === reportedSequence}
                                    isBehindVehicle={reportedSequence !== null && Number(stop.properties.stop_sequence) < reportedSequence}
                                    onOpenStop={openStop}
                                />
                            </motion.div>
                            ))
                        }
                        </AnimatePresence>
                        </div>
                    </div>

                    {/* The last stop's own transfers render outside the line's gutter so the line ends at its dot. */}
                    {terminus && (terminus.properties.connections || terminus.properties.continues_as) && (
                        <div className="pl-7">
                            {terminus.properties.connections && (
                                <StopConnections
                                    connections={terminus.properties.connections}
                                    arrivalTime={terminus.properties.arrival_time || terminus.properties.departure_time}
                                    liveDelay={terminusIsPast ? null : liveDelay}
                                    isPast={terminusIsPast}
                                    defaultOpen={Number(terminus.properties.stop_sequence) === firstTransferSequence}
                                />
                            )}
                            {terminus.properties.continues_as && (
                                <StopContinuation continuation={terminus.properties.continues_as} isPast={terminusIsPast} />
                            )}
                        </div>
                    )}
                </div>
            </div>
        </Collapsible>
    );
};
