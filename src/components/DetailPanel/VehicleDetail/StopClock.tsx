import { StruckTime } from '@/components/StruckTime';
import { DELAY_TONE } from '@/config/ui';
import type { StopClockTimes } from '@/domain/delay';

/** A timeline stop's time column: muted once passed or without live data, else coloured by delay. */
export const StopClock = ({ clock, isPast = false, isStacked }: { clock: StopClockTimes; isPast?: boolean; isStacked?: boolean }) => (
    <StruckTime
        scheduled={clock.scheduled}
        expected={clock.expected}
        tone={isPast ? 'text-muted-foreground' : clock.status ? DELAY_TONE[clock.status] : undefined}
        isStacked={isStacked}
        className="shrink-0 justify-end type-meta text-muted-foreground"
    />
);
