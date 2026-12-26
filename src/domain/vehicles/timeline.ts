import type { StopTimeFeature } from '@/types';
import { isBeforeTrip } from '@shared/rides';
import { addSecondsToTime } from '@shared/time';

/** A placeholder for the unknown part of a trip no timetable trip was matched to (the live-only detail). */
export const isTimelineGap = (stopId: string): boolean => stopId.startsWith('incomplete-gap');

/** Whether the stops are a timetable trip's, not the few a live feed names for an unmatched vehicle. */
export const hasFullTimetable = (stops: StopTimeFeature[]): boolean =>
    stops.length > 0 && !stops.some(s => isTimelineGap(String(s.properties.stop_id ?? '')));

/**
 * The stop an unmatched vehicle last reported, ahead of its final one; null for a timetable trip, before
 * the trip starts, and for a single known stop, which may be either of the two.
 */
export const lastReportedSequence = (stops: StopTimeFeature[], state: string | null | undefined): number | null => {
    if (isBeforeTrip(state) || hasFullTimetable(stops)) return null;
    const known = stops.filter(s => !isTimelineGap(String(s.properties.stop_id ?? '')));
    return known.length > 1 ? Number(known[0].properties.stop_sequence) : null;
};

/** The first stop after `current`; null before the trip starts or after its last stop. */
export const nextStopSequence = (stops: StopTimeFeature[], current: number | null): number | null => {
    if (current === null) return null;
    let next: number | null = null;
    for (const s of stops) {
        const seq = Number(s.properties.stop_sequence);
        if (seq > current && (next === null || seq < next)) next = seq;
    }
    return next;
};

/** Where the timeline draws the vehicle: standing at the stop `sequence`, or on the way to it. */
export interface VehicleMarker {
    sequence: number;
    atStop: boolean;
}

/**
 * The vehicle on the timeline from its last reached stop `current`: there while the feed says it stands at it,
 * otherwise on the way to the next stop; a vehicle past its last stop stays drawn at it.
 */
export const vehicleMarker = (stops: StopTimeFeature[], current: number | null, state: string | null | undefined): VehicleMarker | null => {
    if (current === null) return null;
    if (state === 'at_stop') return { sequence: current, atStop: true };
    const next = nextStopSequence(stops, current);
    return next === null ? { sequence: current, atStop: true } : { sequence: next, atStop: false };
};

/** The first stop from `current` on with transfers, in timetable order. */
export const firstTransferSequence = (stops: StopTimeFeature[], current: number | null): number | null => {
    const first = stops.find((s) => (current === null || Number(s.properties.stop_sequence) >= current) && !!s.properties.connections?.length);
    return first ? Number(first.properties.stop_sequence) : null;
};

/** The zones a stop is in: the open trip's network's, and the other network's where the trip is joined with its. */
export interface StopZones { own?: string; twin?: string }

/** A zone worth showing; PID writes `-` at stops outside its zones. */
export const realZone = (zone: string | undefined): string | undefined => (zone && zone !== '-' ? zone : undefined);

const zonesOf = ({ properties: p }: { properties: StopTimeFeature['properties'] & { twin_zone_id?: string } }): StopZones | null => {
    const own = realZone(p.zone_id), twin = realZone(p.twin_zone_id);
    return own || twin ? { own, twin } : null;
};

/** The zones at the last of `stops` that names any. */
export const lastZones = (stops: StopTimeFeature[]): StopZones | null =>
    stops.reduce<StopZones | null>((last, stop) => zonesOf(stop) ?? last, null);

/** The zones by the sequence of each stop where they change from the stops before, `from` being those before the first; a stop naming none changes nothing. */
export const zoneChanges = (stops: StopTimeFeature[], from: StopZones | null = null): Map<number, StopZones> => {
    const changes = new Map<number, StopZones>();
    let last = from;
    for (const stop of stops) {
        const zones = zonesOf(stop);
        if (!zones || (last && last.own === zones.own && last.twin === zones.twin)) continue;
        changes.set(Number(stop.properties.stop_sequence), zones);
        last = zones;
    }
    return changes;
};

/** The stops the vehicle has already left and those still ahead; all are ahead before the trip starts. */
export const splitTimeline = (stops: StopTimeFeature[], current: number | null): { past: StopTimeFeature[]; upcoming: StopTimeFeature[] } => {
    const past: StopTimeFeature[] = [];
    const upcoming: StopTimeFeature[] = [];
    for (const stop of stops) (current !== null && Number(stop.properties.stop_sequence) < current ? past : upcoming).push(stop);
    return { past, upcoming };
};

/** The stop's expected and scheduled time; the vehicle's live delay overrides the backend's realtime time for upcoming stops. */
export const stopDisplayTimes = (stop: StopTimeFeature, isPast: boolean, isCurrent: boolean, isLastStop: boolean, delay: number | null | undefined) => {
    const { realtime_arrival_time, realtime_departure_time, arrival_time, departure_time } = stop.properties;

    // A terminus departure is the vehicle's layover until its next run (KORDIS trains: hours later).
    const showsDeparture = (isPast || isCurrent) && !isLastStop;
    const rtTime = showsDeparture
        ? (realtime_departure_time || realtime_arrival_time)
        : (realtime_arrival_time || realtime_departure_time);
    const schTime = showsDeparture
        ? (departure_time || arrival_time)
        : (arrival_time || departure_time);

    const realtimeTime = schTime && typeof delay === 'number' && !isPast
        ? addSecondsToTime(schTime, delay)
        : rtTime || schTime;
    const hasRealtime = (!!rtTime && rtTime !== schTime) || (!!schTime && !!delay && delay !== 0 && !isPast);

    return { realtimeTime, scheduledTime: schTime, hasRealtime };
};
