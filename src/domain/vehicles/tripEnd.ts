import { TRIP_CONFIG } from '@/config/transit';
import { secondsOfDayIn } from '@/domain/time';
import type { StopTimeFeature } from '@/types';
import { stopsLeft } from '@shared/rides';
import { timeToSeconds, wrapDaySeconds } from '@shared/time';

/** The trip's last stop by sequence. */
export const lastStopOf = (stops: StopTimeFeature[]): StopTimeFeature | null => {
    let last: StopTimeFeature | null = null;
    for (const s of stops) if (!last || Number(s.properties.stop_sequence) > Number(last.properties.stop_sequence)) last = s;
    return last;
};

/**
 * Seconds since the trip reached its last stop (negative while it still runs), from that stop's realtime
 * or scheduled-plus-delay arrival in timetable time; null without stop times.
 */
export const secondsSinceTripEnd = (stops: StopTimeFeature[], delay: number | null | undefined, nowMs: number, timeZone: string): number | null => {
    const p = lastStopOf(stops)?.properties;
    if (!p) return null;
    const arrival = p.realtime_arrival_time
        ? timeToSeconds(p.realtime_arrival_time)
        : p.arrival_time ? timeToSeconds(p.arrival_time) + (typeof delay === 'number' ? delay : 0) : null;
    if (arrival === null) return null;
    return wrapDaySeconds(secondsOfDayIn(timeZone, nowMs) - arrival);
};

/**
 * Whether the trip is over: its live vehicle has reached the last stop, or the last stop is past by the grace period,
 * a much longer one while the vehicle is still before the last leg. The last leg keeps the short one, as many feeds
 * never report the arrival itself. `lastPassedSequence` is the vehicle's last stop, null without a live vehicle.
 */
export const isTripEnded = (stops: StopTimeFeature[], delay: number | null | undefined, lastPassedSequence: number | null, nowMs: number, timeZone: string): boolean => {
    const last = lastStopOf(stops);
    if (!last) return false;
    const stopsAhead = lastPassedSequence === null ? null : stopsLeft(stops, lastPassedSequence, Number(last.properties.stop_sequence));
    if (stopsAhead === 0) return true;
    const graceS = stopsAhead !== null && stopsAhead > 1 ? TRIP_CONFIG.EN_ROUTE_ENDED_GRACE_S : TRIP_CONFIG.ENDED_GRACE_S;
    const sinceEnd = secondsSinceTripEnd(stops, delay, nowMs, timeZone);
    return sinceEnd !== null && sinceEnd > graceS;
};
