import { cn } from '@/lib/cn';
import { isCatchable } from '@/domain/departures';
import { useMinutesCountdown } from '@/hooks/derived/useMinutesCountdown';

interface MinutesUntilProps {
    timestamp: string;
    /** `muted` for a later departure beside the next one: grey, never the catchable mint. */
    tone?: 'default' | 'muted';
}

/**
 * A glanceable countdown for the home sheet: "Now", whole minutes below an hour, then the city clock
 * time. Green while the departure is still catchable at a run. Boards use the to-the-second `Countdown`.
 */
export const MinutesUntil = ({ timestamp, tone = 'default' }: MinutesUntilProps) => {
    const { countdown, label } = useMinutesCountdown(timestamp);
    return <span className={cn('voice-countdown', tone === 'muted' ? 'text-muted-foreground' : isCatchable(countdown) ? 'text-tint-mint' : 'text-foreground')}>{label}</span>;
};
