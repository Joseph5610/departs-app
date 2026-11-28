import { calculateTimeDifferenceSecs, formatClock, formatExpectedClock } from '@/domain/time';
import { getDelayStatus } from '@/domain/delay';
import { cn } from '@/lib/cn';
import { StruckTime } from '@/components/StruckTime';

/** Right-aligned time column: the expected time coloured by delay, beside the struck timetable time once live data moves it. */
export const TimelineTime = ({ realtimeTime, scheduledTime, hasRealtime, isPast = false }: {
    realtimeTime?: string;
    scheduledTime?: string;
    hasRealtime: boolean;
    isPast?: boolean;
}) => {
    const scheduled = formatClock(scheduledTime ?? realtimeTime);
    const expected = hasRealtime ? formatExpectedClock(realtimeTime) : null;
    const isLate = hasRealtime && !!realtimeTime && !!scheduledTime
        && getDelayStatus(calculateTimeDifferenceSecs(realtimeTime, scheduledTime)) === 'late';
    const color = isPast ? "text-muted-foreground" : hasRealtime ? (isLate ? "text-destructive" : "text-tint-mint") : "text-muted-foreground";

    const isStruck = !!expected && expected !== scheduled;
    return (
        <StruckTime
            scheduled={scheduled}
            expected={isStruck ? expected : null}
            className={cn("shrink-0 justify-end type-meta", isStruck ? "text-muted-foreground" : color)}
            expectedClassName={color}
        />
    );
};
