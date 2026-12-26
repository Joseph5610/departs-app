import React, { useState, useMemo, memo } from 'react';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import { ArrowRightLeft, CornerDownRight, type LucideIcon } from 'lucide-react';
import { navigate } from '@/lib/history';
import { paths } from '@/lib/routes';
import { cn } from '@/lib/cn';
import { SectionHeading } from '@/components/SectionHeading';
import { TRIP_CONFIG } from '@/config/transit';
import { distinctLines } from '@/domain/departures';
import { lineLabel } from '@/domain/routes';
import { Collapsible, CollapsibleTrigger, CollapsibleContent } from '@/components/ui/collapsible';
import { LineBadge } from '@/components/LineBadge';
import { Card } from '@/components/ui/card';
import { Item } from '@/components/ui/item';
import { useOpenedCity } from '@/hooks/useOpenedCity';
import { stopClock } from '@/domain/delay';
import { StopClock } from './StopClock';
import { connectionOutlook, type ConnectionOutlook } from '@/domain/transfers';
import type { Continuation, StopConnection } from '@/types';
import { addSecondsToTime } from '@shared/time';
import { ExpandChevron } from '@/components/Chevrons';

/** A collapsible, labelled block under a stop listing trips a passenger can change to there. */
const StopTransferBlock = ({ icon: Icon, title, isPast, defaultOpen, preview, children }: {
    icon: LucideIcon,
    title: string,
    isPast: boolean,
    defaultOpen: boolean,
    /** Shown in the header while collapsed. */
    preview?: React.ReactNode,
    children: React.ReactNode
}) => {
    const [open, setOpen] = useState(defaultOpen);

    return (
        <Card size="none" className={cn("mb-2 transition-opacity duration-700", isPast && "opacity-40")}>
            <Collapsible open={open} onOpenChange={setOpen}>
                <CollapsibleTrigger className="row-hover-group flex h-9 w-full items-center gap-1.5 px-3.5 text-muted-foreground hover:text-foreground">
                    <Icon size={14} strokeWidth={1.75} className="shrink-0" />
                    <SectionHeading className="shrink-0 text-inherit">{title}</SectionHeading>
                    <span className="flex items-center gap-1 min-w-0 flex-1 overflow-hidden">
                        {!open && preview}
                    </span>
                    <ExpandChevron isOpen={open} inline />
                </CollapsibleTrigger>
                <CollapsibleContent aria-label={title}>
                    {children}
                </CollapsibleContent>
            </Collapsible>
        </Card>
    );
};

type NoteTone = 'muted' | 'positive' | 'warning';

const NOTE_TONE_CLASS: Record<NoteTone, string> = {
    muted: 'text-muted-foreground',
    positive: 'text-tint-mint',
    warning: 'text-destructive font-semibold',
};

const OUTLOOK_TONE: Record<ConnectionOutlook['kind'], NoteTone> = { scheduled: 'muted', ok: 'muted', held: 'positive', missed: 'warning' };

/** One onward trip; opens it when its trip id is known. */
const ConnectionRow = ({ city, tripId, vehicleId, line, routeColor, headsign, time, delay, note, tone = 'muted' }: {
    /** The onward trip's network, when not the open trip's. */
    city?: string,
    tripId?: string,
    vehicleId?: string,
    line: string,
    routeColor?: string,
    headsign: string,
    time?: string,
    delay?: number | null,
    note?: string,
    tone?: NoteTone
}) => {
    const openedCity = useOpenedCity();

    const hasRealtime = !!time && typeof delay === 'number' && delay !== 0;
    const realtimeTime = time && typeof delay === 'number' && delay !== 0 ? addSecondsToTime(time, delay) : time;
    const clock = time ? stopClock({ realtimeTime, scheduledTime: time, hasRealtime }) : null;

    const content = (
        <>
            <LineBadge name={line} routeColor={routeColor} size="lg" />
            <span className="flex flex-col min-w-0 flex-1">
                <span className="type-row truncate">{headsign}</span>
                {note && (
                    <span className={cn(
                        "type-note",
                        NOTE_TONE_CLASS[tone]
                    )}>
                        {note}
                    </span>
                )}
            </span>
            {clock && <StopClock clock={clock} />}
        </>
    );
    const row = "[--row-sep:3.625rem]";

    if (!tripId) return <Item className={row}>{content}</Item>;
    return (
        <Item
            render={<button type="button" onClick={() => navigate(paths.trip(city ?? openedCity, tripId, vehicleId))} />}
            className={row}
        >
            {content}
        </Item>
    );
};

/** The line under an onward trip: what its live outlook means for the passenger, else how long it waits by timetable. */
const outlookNote = (t: TFunction, c: StopConnection, outlook: ConnectionOutlook): string => {
    if (outlook.kind === 'missed') return t('map.vehicleDetails.connections.mayNotWait');
    if (outlook.kind === 'held') return t('map.vehicleDetails.connections.waitsForYou', { minutes: Math.max(1, Math.round(outlook.holdS / 60)) });
    return t('map.vehicleDetails.connections.waitsUpTo', { minutes: Math.round(c.max_wait_s / 60) });
};

/**
 * Onward trips that wait at this stop for the viewed trip, weighed against its `liveDelay` arriving
 * at `arrivalTime`. Without a live delay (a past stop, a timetable-only trip) they show the timetable.
 */
export const StopConnections = memo(({ connections, arrivalTime, liveDelay, isPast, defaultOpen }: {
    connections: StopConnection[],
    arrivalTime: string,
    liveDelay: number | null,
    isPast: boolean,
    defaultOpen: boolean
}) => {
    const { t } = useTranslation();
    const outlooks = useMemo(() => connections.map((c) => connectionOutlook(c, arrivalTime, liveDelay)), [connections, arrivalTime, liveDelay]);

    const previewLines = useMemo(() => distinctLines(connections), [connections]);

    const hiddenLines = previewLines.length - TRIP_CONFIG.TRANSFER_PREVIEW_LINES;
    const preview = (
        <>
            {previewLines.slice(0, TRIP_CONFIG.TRANSFER_PREVIEW_LINES).map(([line, color]) => (
                <LineBadge key={line} name={line} routeColor={color} size="row" />
            ))}
            {hiddenLines > 0 && <span className="shrink-0 tabular-nums">+{hiddenLines}</span>}
        </>
    );

    return (
        <StopTransferBlock
            icon={ArrowRightLeft}
            title={t('map.vehicleDetails.connections.title')}
            isPast={isPast}
            defaultOpen={defaultOpen}
            preview={preview}
        >
            {connections.map((c, i) => {
                const outlook = outlooks[i];
                return (
                    <ConnectionRow
                        key={c.trip_id}
                        city={c.city}
                        tripId={c.trip_id}
                        vehicleId={c.vehicle_id}
                        line={lineLabel(c)}
                        routeColor={c.route_color}
                        headsign={c.headsign}
                        time={c.departure_time}
                        delay={outlook.delayS}
                        note={outlookNote(t, c, outlook)}
                        tone={OUTLOOK_TONE[outlook.kind]}
                    />
                );
            })}
        </StopTransferBlock>
    );
});

StopConnections.displayName = 'StopConnections';

/** The trip the vehicle continues as after its last stop. */
export const StopContinuation = memo(({ continuation, isPast }: {
    continuation: Continuation,
    isPast: boolean
}) => {
    const { t } = useTranslation();

    return (
        <StopTransferBlock
            icon={CornerDownRight}
            title={t('map.vehicleDetails.continuesAs')}
            isPast={isPast}
            defaultOpen
            preview={<LineBadge name={continuation.line} routeColor={continuation.route_color} size="row" />}
        >
            <ConnectionRow
                tripId={continuation.trip_id}
                vehicleId={continuation.vehicle_id}
                line={continuation.line}
                routeColor={continuation.route_color}
                headsign={continuation.headsign}
                time={continuation.departure_time}
            />
        </StopTransferBlock>
    );
});

StopContinuation.displayName = 'StopContinuation';
