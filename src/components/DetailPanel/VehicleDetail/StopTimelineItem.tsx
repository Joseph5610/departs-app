import { memo } from 'react';
import type { Ref } from 'react';
import { useTranslation } from 'react-i18next';
import { cn } from '@/lib/cn';
import { isTimelineGap, stopDisplayTimes, stopZones, type VehicleMarker } from '@/domain/vehicles';
import { useInterchanges } from '@/hooks/derived/useInterchanges';
import { InterchangeBadges } from '@/components/InterchangeBadges';
import { stopClock } from '@/domain/delay';
import { StopClock } from './StopClock';
import { StopConnections, StopContinuation } from './StopTransfers';
import { StopZonesLine, type ZoneNetworks } from './StopZonesLine';
import type { TimelineStop } from './types';
import type { JourneyMark } from '@/types';
import { Pressable } from '@/components/Pressable';
import { RequestStopMark } from '@/components/RequestStopMark';
import { TimelineVehicleMarker } from './TimelineVehicleMarker';
import { timelineDot } from './timelineDot';
import { AnimatePresence, motion } from 'framer-motion';
import { TIMELINE_PULSE } from '@/config/ui';

export const StopTimelineItem = memo(({ rowRef, stop, routeName, tripId, isPast, effectiveSequence, vehicle, delay, liveDelay, isFirstTransfer, isLastStop, hasZones, zoneNetworks, exitKind, isOnJourney = false, isLastReported = false, isBehindVehicle = false, onOpenStop }: {
    /** Measures the row itself, without the transfers under it. */
    rowRef?: Ref<HTMLDivElement>,
    stop: TimelineStop,
    routeName: string,
    tripId: string,
    isPast: boolean,
    effectiveSequence: number | null,
    /** Where the live vehicle is drawn; null without a live position. */
    vehicle: VehicleMarker | null,
    delay?: number | null,
    /** The trip's live delay, which onward transfers are weighed against; null keeps them on the timetable. */
    liveDelay: number | null,
    isFirstTransfer: boolean,
    /** The line's own last stop; its transfer card is rendered outside the line's gutter instead. */
    isLastStop: boolean,
    /** Some stop of the trip names a zone. */
    hasZones: boolean,
    zoneNetworks: ZoneNetworks | null,
    /** A stop of the user's trip: where they get off (`own`) or board (`board`), or the exit a shared ride link marks (`shared`). */
    exitKind: JourneyMark,
    /** Between the vehicle and the ride's exit. */
    isOnJourney?: boolean,
    /** The stop a vehicle without a timetable trip last reported. */
    isLastReported?: boolean,
    /** An unknown part of the route the vehicle has already driven. */
    isBehindVehicle?: boolean,
    /** Opens a stop's board from the timeline. */
    onOpenStop: (stop: TimelineStop) => void
}) => {
    const { t } = useTranslation();
    const { forStop } = useInterchanges();
    const stopSeq = Number(stop.properties.stop_sequence);
    const isCurrent = stopSeq === effectiveSequence;
    const hasVehicle = vehicle?.sequence === stopSeq;
    /** The stop the vehicle is heading to; the one it just left reads as behind it. */
    const isNext = hasVehicle && !vehicle.atStop;
    const isLeft = isCurrent && !!vehicle && !vehicle.atStop;
    const isExit = exitKind !== null;

    const rawStopId = stop.properties.stop_id ? String(stop.properties.stop_id) : '';

    if (isTimelineGap(rawStopId)) {
        return (
            <div aria-hidden="true" className={cn("relative", stopSeq === 1 ? "h-3" : "h-8")}>
                <div className={cn(
                    "timeline-gap absolute -bottom-3 -left-4.75 w-1.5",
                    stopSeq === 1 ? "top-0" : "-top-3",
                    isPast || isBehindVehicle ? "text-label-3" : "text-(--line)",
                )} />
            </div>
        );
    }

    const nameClass = isLeft ? "text-muted-foreground font-medium" : isCurrent ? "text-foreground font-semibold" : isNext ? "text-foreground font-semibold" : isPast ? "text-label-3 font-normal" : "text-foreground font-medium";
    const clock = stopClock(stopDisplayTimes(stop, isPast, isCurrent, isLastStop, delay));

    return (
        <>
            <div ref={rowRef} className={cn("group flex justify-between items-center relative py-1.5", hasZones ? "min-h-12" : "min-h-10")}>
                {/* Its own presence, so the rows' `initial={false}` does not jump this loop to its end. */}
                <AnimatePresence>
                {isNext && (
                    <motion.div
                        key="arrival"
                        aria-hidden="true"
                        className="absolute -left-5 top-1/2 size-2 -translate-y-1/2 rounded-full bg-foreground"
                        initial={{ opacity: 0, scale: 1 }}
                        animate={{ opacity: [0, 0, 0.4, 0], scale: [1, 1, 1.9, 3] }}
                        exit={{ opacity: 0, transition: { duration: 0.2 } }}
                        transition={{ ...TIMELINE_PULSE, times: [0, 0.65, 0.75, 1] }}
                    />
                )}
                </AnimatePresence>

                <div className={cn(
                    timelineDot({
                        tone: exitKind === 'own' ? 'ownExit'
                            : isExit ? 'exit'
                            : isLastStop && !isPast ? 'terminus'
                            : isPast && !isOnJourney ? 'past' : 'stop',
                    }),
                    "absolute top-1/2 -translate-y-1/2 z-0 transition-colors duration-300",
                    isLastStop ? "-left-5.5 size-3" : "-left-5 size-2",
                )} />

                {hasVehicle && <TimelineVehicleMarker tripId={tripId} atStop={vehicle.atStop} />}

                <div className="min-w-0 flex-1 pr-3">
                    <div className="flex items-center gap-1.5 min-w-0">
                        {rawStopId ? (
                            <Pressable
                                onClick={() => onOpenStop(stop)}
                                aria-label={t('map.vehicleDetails.viewStopDepartures', { stopName: stop.properties.stop_name })}
                                className={cn(
                                    // The whole row is the target; the row is what it is positioned to.
                                    "before:absolute before:-inset-y-0.5 before:inset-x-0 type-row line-clamp-2 min-w-0 text-left transition-colors duration-700 focus-visible:ring-1 focus-visible:ring-ring rounded-badge hover:underline active:opacity-80",
                                    nameClass
                                )}
                            >
                                {stop.properties.stop_name}
                            </Pressable>
                        ) : (
                            <span className={cn("type-row line-clamp-2 min-w-0 transition-colors duration-700", nameClass)}>
                                {stop.properties.stop_name}
                            </span>
                        )}
                        {/* The marks draw their weight below their middle, so a pixel up sets them level with the name. */}
                        {stop.properties.is_request_stop && (
                            <span className="relative flex -translate-y-px"><RequestStopMark size={14} /></span>
                        )}
                        <div className="relative flex gap-1 shrink-0 -translate-y-px">
                            <InterchangeBadges codes={forStop(stop.properties.stop_name, routeName)} />
                        </div>
                    </div>
                    <div className="flex flex-wrap items-baseline gap-x-2">
                        {isExit ? (
                            <span className="type-label text-tint-mint">{exitKind === 'shared' ? t('share.sharedExit') : exitKind === 'board' ? t('myTrip.boardHere') : t('ride.yourStop')}</span>
                        ) : isLastReported ? (
                            <span className="type-note text-muted-foreground">{t('map.vehicleDetails.lastReportedStop')}</span>
                        ) : null}
                        {hasZones && <StopZonesLine zones={stopZones(stop)} networks={zoneNetworks} />}
                    </div>
                </div>
                <StopClock clock={clock} isPast={isPast} />
            </div>
            {!isLastStop && stop.properties.connections && (
                <StopConnections
                    connections={stop.properties.connections}
                    arrivalTime={stop.properties.arrival_time || stop.properties.departure_time}
                    liveDelay={isPast ? null : liveDelay}
                    isPast={isPast}
                    defaultOpen={isFirstTransfer}
                />
            )}
            {!isLastStop && stop.properties.continues_as && (
                <StopContinuation continuation={stop.properties.continues_as} isPast={isPast} />
            )}
        </>
    );
});

StopTimelineItem.displayName = 'StopTimelineItem';
