/**
 * Trip rules the app and the server's ride watch both apply, so the countdown on screen and the pushed alerts agree.
 */
import { addSecondsToTime, timeDifferenceSecs } from './time';

export const TRIP_RULES = {
    /** A trip this long after its departure from the rider's stop (or after it was saved, when already aboard) is over: the app drops it, the server its pushes. */
    MAX_AGE_MS: 4 * 3600_000,
    /** Without a live position, the rider counts as boarded this long after the expected departure from their stop. */
    BOARD_GRACE_MS: 2 * 60_000,
    /** A boarding stop's timetable time is read as at most this long behind now, else as up to `TIMETABLE_AHEAD_MS` ahead. */
    TIMETABLE_BEHIND_MS: 3 * 3600_000,
    /** How far ahead a boarding stop may be: together with `TIMETABLE_BEHIND_MS`, one day. */
    TIMETABLE_AHEAD_MS: 21 * 3600_000,
};

/** The push protocol between the app and the server's ride watch. */
export const RIDE_PROTOCOL = {
    /** Notification tags, per trip (`tripNotificationTag`): `arrived` replaces `next`, `cancelled` replaces `soon`, trips never each other. */
    EXIT_TAG: 'ride-own',
    BOARD_TAG: 'departure-reminder',
    /** Placeholder in a boarding alert's texts the server puts the minutes left into. */
    MINUTES_TOKEN: '{min}',
    /** Longest lead (minutes before the departure) a boarding alert may ask for: the app's fixed leads or the user's walk. */
    MAX_LEAD_MIN: 60,
};

/** The rider's boarding stop, as the app registers it and the server watches it. */
export interface WatchBoard {
    /** The stop's sequence on the trip. */
    sequence: number;
    /** Timetable departure from it, epoch ms. */
    scheduledMs: number;
    /** Minutes before the departure the boarding alert comes; null: no boarding alert, the stop only starts the exit watch. */
    leadMin: number | null;
}

/** A notification's texts, already in the rider's language. */
export interface PushText {
    title: string;
    body: string;
}

/** The notification for each alert the rider asked for, sent as given; `soon` carries `RIDE_PROTOCOL.MINUTES_TOKEN`. */
export interface TripPushTexts {
    next?: PushText;
    arrived?: PushText;
    soon?: PushText;
    cancelled?: PushText;
}

/** What `POST /api/[city]/ride` takes to watch a trip, besides the device's subscription. */
export interface RideRegistration {
    tripId: string;
    /** Null: no exit alert (a trip ridden to its end). */
    exitSequence: number | null;
    board: WatchBoard | null;
    texts: TripPushTexts;
    /** The app page the notification opens. */
    path: string;
}

/** A trip's notification tag, so the app's own alert and a push of the same kind replace each other. */
export const tripNotificationTag = (base: string, tripId: string): string => `${base}:${tripId}`;

/** Whether a detail's delay is the feed's: a live vehicle's, or a TripUpdate's for a trip without a position. A timetable-only detail's is not. */
export const hasLiveDelay = (detail: { is_static_fallback?: boolean; has_trip_update?: true }): boolean =>
    !detail.is_static_fallback || !!detail.has_trip_update;

/** A trip's live position as the vehicle-detail API reports it. */
export interface TripPosition {
    is_static_fallback?: boolean;
    state_position?: string | null;
    last_stop_sequence?: number | null;
}

/** A trip's call as the vehicle-detail API reports it. */
export interface TripCall {
    properties: { stop_sequence: number; departure_time?: string | null; realtime_departure_time?: string | null };
}

const NOT_STARTED = new Set(['before_track', 'before_track_delayed']);
/** Whether the vehicle still waits before its trip, so the stop it last reported can be its previous trip's. */
export const isBeforeTrip = (state: string | null | undefined): boolean => NOT_STARTED.has(state ?? '');

/** The stop the live vehicle last passed; null for a timetable-only trip or one that hasn't started. */
export const liveStopSequence = (detail: TripPosition | null | undefined): number | null => {
    if (!detail || detail.is_static_fallback || isBeforeTrip(detail.state_position)) return null;
    const seq = detail.last_stop_sequence;
    return seq === null || seq === undefined ? null : Number(seq);
};

/** Whether the vehicle has left the stop at `sequence`: it passed it, or reported it and isn't standing there any more. Null without a live position. */
export const hasLeftStop = (detail: TripPosition | null | undefined, sequence: number): boolean | null => {
    const current = liveStopSequence(detail);
    if (current === null) return null;
    return current > sequence || (current === sequence && detail?.state_position !== 'at_stop');
};

/** Whether boarding at `sequence` is over: the vehicle left the stop, or the clock passed its expected departure plus the grace (a live position can stall). */
export const isBoardingOver = (detail: TripPosition | null | undefined, sequence: number, expectedMs: number, now: number): boolean =>
    hasLeftStop(detail, sequence) === true || now >= expectedMs + TRIP_RULES.BOARD_GRACE_MS;

/** Stops after `current` up to and including the exit. */
export const stopsLeft = (stops: readonly TripCall[], current: number, exitSequence: number): number => {
    let count = 0;
    for (const s of stops) {
        const seq = Number(s.properties.stop_sequence);
        if (seq > current && seq <= exitSequence) count++;
    }
    return count;
};

/**
 * The exit moment a live position at `current` shows: `arrived` at the exit or the trip's last stop, `next` one
 * stop before the exit; null otherwise. The app's ride bar and the server's ride pushes both read it.
 */
export const exitMoment = (stops: readonly TripCall[], current: number, exitSequence: number): 'next' | 'arrived' | null => {
    let last: number | null = null;
    for (const s of stops) last = Math.max(last ?? 0, Number(s.properties.stop_sequence));
    if (current >= exitSequence || (last !== null && current >= last)) return 'arrived';
    return stopsLeft(stops, current, exitSequence) === 1 ? 'next' : null;
};

/** The trip's call at `sequence`. */
export const callAt = <T extends { properties: { stop_sequence: number } }>(stops: readonly T[], sequence: number): T | undefined =>
    stops.find(s => Number(s.properties.stop_sequence) === sequence);

/** Seconds the trip runs late at the stop at `sequence`: its own realtime departure, else the trip's delay; null when unknown. */
export const delayAtStop = (stops: readonly TripCall[], sequence: number, tripDelaySecs: number | null | undefined): number | null => {
    const p = callAt(stops, sequence)?.properties;
    if (p?.realtime_departure_time && p.departure_time) return timeDifferenceSecs(p.realtime_departure_time, p.departure_time);
    return typeof tripDelaySecs === 'number' ? tripDelaySecs : null;
};

/** A trip's delay as the vehicle-detail API reports it, for when it leaves a stop. */
interface TripDelayReport {
    is_static_fallback?: boolean;
    has_trip_update?: true;
    delay?: number | null;
    stop_times?: { features: readonly TripCall[] };
}

/** When a trip is expected to leave the rider's stop, epoch ms: its timetable time plus the live delay there; the timetable alone without a live delay. */
export const boardDepartureMs = (detail: TripDelayReport | null | undefined, sequence: number, scheduledMs: number): number =>
    detail && hasLiveDelay(detail) ? scheduledMs + (delayAtStop(detail.stop_times?.features ?? [], sequence, detail.delay) ?? 0) * 1000 : scheduledMs;

/** A call's realtime times under a delay: the timetable's moved by it; one the timetable leaves out stays as it was. */
export const delayedTimes = (
    call: { arrival_time: string; departure_time: string; realtime_arrival_time?: string; realtime_departure_time?: string }, delaySecs: number,
): { realtime_arrival_time?: string; realtime_departure_time?: string } => ({
    realtime_arrival_time: call.arrival_time ? addSecondsToTime(call.arrival_time, delaySecs) : call.realtime_arrival_time,
    realtime_departure_time: call.departure_time ? addSecondsToTime(call.departure_time, delaySecs) : call.realtime_departure_time,
});
