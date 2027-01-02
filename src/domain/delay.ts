import { DELAY_BADGE_TOLERANCE_S } from '@/config/transit';
import { timeDifferenceSecs } from '@shared/time';
import { formatClock, formatExpectedClock } from './time';

/**
 * Formats a delay in seconds into a human readable string (±M:SS or ±Ss), with a typographic minus.
 */
export const formatDelay = (seconds: number | null | undefined): string | null => {
    if (seconds === null || seconds === undefined || isNaN(seconds)) return null;
    if (seconds === 0) return '';

    const absSeconds = Math.abs(seconds);
    const mins = Math.floor(absSeconds / 60);
    const secs = absSeconds % 60;
    const sign = seconds > 0 ? '+' : '−';

    if (mins === 0) return `${sign}${secs}s`;
    return `${sign}${mins}:${secs.toString().padStart(2, '0')}`;
};

/** How a delay reads on vehicle badges and stop times. */
export type DelayStatus = 'late' | 'early' | 'onTime';

export const getDelayStatus = (delaySec: number): DelayStatus =>
    delaySec > DELAY_BADGE_TOLERANCE_S ? 'late' : delaySec < -DELAY_BADGE_TOLERANCE_S ? 'early' : 'onTime';

/** Whole minutes of a delay or lead for a badge, never below one. */
export const delayMinutes = (delaySec: number): number => Math.max(1, Math.round(Math.abs(delaySec) / 60));

/** A stop's shown times and how late the live one is. */
export interface StopClockTimes {
    scheduled: string;
    expected: string | null;
    status: DelayStatus | null;
}

/**
 * A stop's timetable time, the expected one once live data moves it to another minute, and how late that is;
 * `status` is null without live data.
 */
export const stopClock = ({ realtimeTime, scheduledTime, hasRealtime }: {
    realtimeTime?: string;
    scheduledTime?: string;
    hasRealtime: boolean;
}): StopClockTimes => {
    const scheduled = formatClock(scheduledTime ?? realtimeTime);
    const expected = hasRealtime ? formatExpectedClock(realtimeTime) : null;
    const status = !hasRealtime ? null
        : realtimeTime && scheduledTime ? getDelayStatus(timeDifferenceSecs(realtimeTime, scheduledTime)) : 'onTime';
    return { scheduled, expected: expected && expected !== scheduled ? expected : null, status };
};
