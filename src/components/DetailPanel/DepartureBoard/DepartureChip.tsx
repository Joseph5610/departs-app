import { memo } from 'react';
import { useTranslation } from 'react-i18next';
import { cn } from '@/lib/cn';
import { Button } from '@/components/ui/button';
import { departureClock, departureKey, liveStatus } from '@/domain/departures';
import { useMinutesCountdown } from '@/hooks/derived/useMinutesCountdown';
import { useTripMark } from '@/hooks/derived/useTripMark';
import { useDepartureTap } from '@/hooks/features/useTapClick';
import type { Departure, DepartureClickHandler } from '@/types';
import { LiveSignal } from '@/components/LiveSignal';
import { useLiveStatusLabel } from '@/hooks/derived/useLiveStatusLabel';
import { ButtonTooltip } from '@/components/ButtonTooltip';

interface DepartureChipProps {
    departure: Departure;
    timeZone: string;
    isHighlighted: boolean;
    onDepartureClick: DepartureClickHandler;
}

/** A later departure of a direction: minutes away below an hour, then its clock time, with its live state. */
export const DepartureChip = memo(({ departure: dep, timeZone, isHighlighted, onDepartureClick }: DepartureChipProps) => {
    const { t } = useTranslation();
    const mark = useTripMark(dep.tripId, isHighlighted);
    const tap = useDepartureTap(dep, onDepartureClick);
    const statusLabel = useLiveStatusLabel(dep);
    const { label } = useMinutesCountdown(dep.timestamp);

    const { scheduled, expected } = departureClock(dep, timeZone);
    const departs = t('map.departures.departsAt', { time: expected ?? scheduled });
    const tooltip = dep.isCanceled ? `${departs} · ${t('map.departures.canceled')}` : statusLabel ? `${departs} · ${statusLabel}` : departs;

    return (
        <ButtonTooltip label={tooltip}>
        <Button
            variant="pill"
            size="chip"
            {...tap}
            data-departure={departureKey(dep)}
            data-testid={`departure-item-${dep.tripId}`}
            aria-label={`${label}, ${tooltip}`}
            className={cn(
                "voice-countdown",
                dep.isCanceled && "line-through opacity-60",
                mark && "bg-primary/15 text-foreground ring-1 ring-primary/60"
            )}
        >
            <LiveSignal status={liveStatus(dep)} className="size-2.5" />
            {label}
        </Button>
        </ButtonTooltip>
    );
});

DepartureChip.displayName = 'DepartureChip';
