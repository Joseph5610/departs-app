import { describe, expect, it } from 'vitest';
import { stopTime } from '@/test/factories';
import { firstTransferSequence, hasZones, lastReportedSequence, nextStopSequence, splitTimeline, stopDisplayTimes, stopZones, vehicleMarker } from './timeline';
import { isTripEnded } from './tripEnd';
import { liveDelayOf, vehicleNotice } from './status';

const connection = { trip_id: 't9', line: '9', type: 'tram' as const, headsign: 'Spojovací', departure_time: '14:12:00', delay: null, max_wait_s: 120, min_transfer_s: 60 };

describe('timeline positions', () => {
    const stops = [stopTime(1, '14:00:00'), stopTime(2, '14:05:00'), stopTime(3, '14:10:00', { connections: [connection] }), stopTime(5, '14:20:00')];

    it('finds the next stop by sequence, skipping gaps in the numbering', () => {
        expect(nextStopSequence(stops, 3)).toBe(5);
        expect(nextStopSequence(stops, 5)).toBeNull();
        expect(nextStopSequence(stops, null)).toBeNull();
    });

    it('draws a standing vehicle at its stop and a moving one on the way to the next', () => {
        expect(vehicleMarker(stops, 3, 'at_stop')).toEqual({ sequence: 3, atStop: true });
        expect(vehicleMarker(stops, 3, 'on_track')).toEqual({ sequence: 5, atStop: false });
        expect(vehicleMarker(stops, 5, 'on_track')).toEqual({ sequence: 5, atStop: true });
        expect(vehicleMarker(stops, null, 'at_stop')).toBeNull();
    });

    it('splits the stops the vehicle left from those ahead, all ahead before it starts', () => {
        const seqs = (list: typeof stops) => list.map(s => s.properties.stop_sequence);
        expect(seqs(splitTimeline(stops, 3).past)).toEqual([1, 2]);
        expect(seqs(splitTimeline(stops, 3).upcoming)).toEqual([3, 5]);
        expect(splitTimeline(stops, null)).toEqual({ past: [], upcoming: stops });
    });

    it('finds the first stop with transfers from the current one on', () => {
        expect(firstTransferSequence(stops, 2)).toBe(3);
        expect(firstTransferSequence(stops, 4)).toBeNull();
    });

    it('names the last reported stop only of a running unmatched trip that also knows its final one', () => {
        const gap = (seq: number) => stopTime(seq, '', { stop_id: 'incomplete-gap' });
        const unmatched = [gap(1), stopTime(2, '14:05:00'), gap(3), stopTime(4, '')];
        expect(lastReportedSequence(unmatched, 'on_track')).toBe(2);
        expect(lastReportedSequence(unmatched, 'before_track')).toBeNull();
        expect(lastReportedSequence([gap(1), stopTime(2, '')], 'on_track')).toBeNull();
        expect(lastReportedSequence(stops, 'on_track')).toBeNull();
    });
});

describe('stopDisplayTimes', () => {
    // KORDIS trains lay over at the terminus for hours; its departure time is the next run, not this trip.
    it('shows the terminus arrival even once the vehicle is there', () => {
        const terminus = stopTime(9, '14:30:00', { departure_time: '17:10:00' });

        expect(stopDisplayTimes(terminus, false, true, true, 0).scheduledTime).toBe('14:30:00');
        expect(stopDisplayTimes(terminus, false, true, false, 0).scheduledTime).toBe('17:10:00');
    });

    it('projects the live delay onto upcoming stops but keeps the recorded time of past ones', () => {
        const stop = stopTime(4, '14:15:00', { realtime_arrival_time: '14:16:00' });

        expect(stopDisplayTimes(stop, false, false, false, 120)).toMatchObject({ realtimeTime: '14:17:00', hasRealtime: true });
        expect(stopDisplayTimes(stop, true, false, false, 120)).toMatchObject({ realtimeTime: '14:16:00', hasRealtime: true });
    });
});

describe('vehicleNotice', () => {
    it('warns in order of severity: cancelled, then timetable-only, then the vehicle state', () => {
        expect(vehicleNotice('canceled', true, false)).toBe('canceled');
        expect(vehicleNotice('off_track', true, false)).toBe('staticFallback');
        expect(vehicleNotice('before_track', true, false, true)).toBe('staticFallbackDelayed');
        expect(vehicleNotice('before_track_delayed', false, false)).toBe('beforeTrackDelayed');
        expect(vehicleNotice('before_track', false, false)).toBe('previousTrip');
        expect(vehicleNotice('on_track', false, false)).toBeNull();
    });

    it('stops warning about a timetable-only trip once it has ended', () => {
        expect(vehicleNotice('on_track', true, true)).toBeNull();
        expect(vehicleNotice('before_track', true, true, true)).toBeNull();
        expect(vehicleNotice('off_track', false, true)).toBeNull();
        expect(vehicleNotice('canceled', true, true)).toBe('canceled');
    });
});

// A static fallback's delay (Golemio sends 0) is no live delay unless the feed's TripUpdate backs it.
describe('liveDelayOf', () => {
    it('drops the delay of a timetable-only trip', () => {
        expect(liveDelayOf({ delay: 120 })).toBe(120);
        expect(liveDelayOf({ delay: null })).toBeNull();
        expect(liveDelayOf({ delay: 0, is_static_fallback: true })).toBeNull();
        expect(liveDelayOf({ delay: 90, is_static_fallback: true, has_trip_update: true })).toBe(90);
    });
});

// Brno, Prešov and DÚK send a last stop past midnight already on the clock (`00:20`, not `24:20`).
describe('isTripEnded across midnight', () => {
    const TZ = 'Europe/Prague';
    const at = (prague: string) => Date.parse(`2026-10-07T${prague}:00+02:00`);
    const endingAt = (time: string) => [stopTime(1, '23:00:00'), stopTime(2, time, { realtime_arrival_time: time })];

    it('keeps a trip ending just after midnight running before midnight', () => {
        expect(isTripEnded(endingAt('00:20:00'), 0, null, at('23:30'), TZ)).toBe(false);
    });

    it('ends a trip that finished just before midnight once the clock is past it', () => {
        expect(isTripEnded(endingAt('23:50:00'), 0, null, Date.parse('2026-10-08T00:10:00+02:00'), TZ)).toBe(true);
    });

    it('reads a service-day time past 24:00 as after midnight', () => {
        expect(isTripEnded(endingAt('24:30:00'), 0, null, Date.parse('2026-10-08T00:10:00+02:00'), TZ)).toBe(false);
    });
});

describe('isTripEnded with a live vehicle', () => {
    const TZ = 'Europe/Prague';
    const at = (prague: string) => Date.parse(`2026-10-07T${prague}:00+02:00`);
    const stops = [stopTime(1, '14:00:00'), stopTime(2, '14:10:00'), stopTime(3, '14:20:00'), stopTime(4, '14:30:00')];

    it('keeps a trip running past its expected end while the vehicle has stops before the last leg', () => {
        expect(isTripEnded(stops, 120, 2, at('14:45'), TZ)).toBe(false);
    });

    it('ends it at the last stop, whatever the clock says', () => {
        expect(isTripEnded(stops, 0, 4, at('14:25'), TZ)).toBe(true);
    });

    it('ends it by the clock on the last leg, whose arrival a feed may never report', () => {
        expect(isTripEnded(stops, 0, 3, at('14:31'), TZ)).toBe(false);
        expect(isTripEnded(stops, 0, 3, at('14:33'), TZ)).toBe(true);
    });

    it('ends a trip a parked vehicle is left on long after its end', () => {
        expect(isTripEnded(stops, 0, 1, at('15:01'), TZ)).toBe(true);
    });
});

describe('stopZones', () => {
    const at = (zone_id?: string, twin_zone_id?: string) => stopZones(stopTime(1, '12:00:00', { zone_id, ...{ twin_zone_id } }));

    it('names the zones of both networks at a stop, or the one that has any', () => {
        expect(at('4', '791')).toEqual({ own: '4', twin: '791' });
        expect(at('-', '791')).toEqual({ twin: '791' });
    });

    it('names none at a stop without a zone, or with PID\'s dash', () => {
        expect(at()).toBeNull();
        expect(at('-')).toBeNull();
    });

    it('are on a trip as soon as one of its stops names one', () => {
        const stops = [stopTime(1, '12:00:00', { zone_id: '-' }), stopTime(2, '12:05:00')];
        expect(hasZones(stops)).toBe(false);
        expect(hasZones([...stops, stopTime(3, '12:10:00', { zone_id: '990' })])).toBe(true);
    });
});
