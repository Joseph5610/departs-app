import { WALKING } from '@/config/transit';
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
    const isCatchable = countdown.kind === 'now' || (countdown.kind === 'minutes' && countdown.minutes * 60 < WALKING.CATCH_BUFFER_S);
    return <span className={tone === 'muted' ? 'text-muted-foreground' : isCatchable ? 'text-tint-mint' : 'text-foreground'}>{label}</span>;
};
