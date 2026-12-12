import { describe, expect, it } from 'vitest';
import type { TripTrack } from '../../../_feeds/gtfs/tripTracks';
import { runningTrips, type Schedule } from '../../../_feeds/gtfs/schedule';
import type { LocalClock } from '../../../_core/utils/time';
import { closestRunningTrip, distanceFromSchedule } from './scheduleFit';

const clock = (mins: number): LocalClock => ({ date: '20261211', previousDate: '20261210', secs: mins * 60, mins });

/** A trip due north from (49.40, 15.59) to (49.41, 15.59), leaving `startMins`, ten minutes per leg. */
const track = (startMins: number, lastStopId = 'B'): TripTrack => ({
    stopIds: ['A', 'M', lastStopId],
    lastArrivalSecs: (startMins + 20) * 60,
    departureSecs: [startMins * 60, (startMins + 10) * 60, (startMins + 20) * 60],
    lat: [49.40, 49.405, 49.41],
    lon: [15.59, 15.59, 15.59],
});

const tracks: Record<string, TripTrack> = { early: track(600), late: track(630), elsewhere: track(600, 'C') };
const trackOf = async (tripId: string) => tracks[tripId] ?? null;
const options = { marginSecs: 600, maxDistanceM: 1_000 };
const at = (lat: number, delaySecs: number | null = null) => ({ latitude: lat, longitude: 15.59, delaySecs });

describe('distanceFromSchedule', () => {
    it('measures from the leg the timetable puts the trip on now', () => {
        expect(distanceFromSchedule(at(49.4025), { tripId: 'early', offsetMins: 0 }, tracks.early, clock(605), 600)).toBeLessThan(1);
    });

    it('shifts the timetable by the delay', () => {
        expect(distanceFromSchedule(at(49.4025, 600), { tripId: 'early', offsetMins: 0 }, tracks.early, clock(615), 600)).toBeLessThan(1);
    });

    it('is null for a trip not running now', () => {
        expect(distanceFromSchedule(at(49.4025), { tripId: 'late', offsetMins: 0 }, tracks.late, clock(605), 300)).toBeNull();
    });
});

describe('closestRunningTrip', () => {
    const candidates = [{ tripId: 'early', offsetMins: 0 }, { tripId: 'late', offsetMins: 0 }];

    it('picks the trip whose timetable is nearest the vehicle', async () => {
        // At 10:25 the early trip is at its end, the late one has not left yet.
        expect((await closestRunningTrip(at(49.4099), candidates, trackOf, clock(625), options))?.tripId).toBe('early');
        expect((await closestRunningTrip(at(49.4001), candidates, trackOf, clock(625), options))?.tripId).toBe('late');
    });

    it('keeps only trips ending at the reported destination', async () => {
        const all = [{ tripId: 'elsewhere', offsetMins: 0 }, ...candidates];
        expect((await closestRunningTrip(at(49.4025), all, trackOf, clock(605), options, id => id === 'C'))?.tripId).toBe('elsewhere');
    });

    it('finds none beyond the distance limit', async () => {
        expect(await closestRunningTrip(at(49.45), candidates, trackOf, clock(605), options)).toBeNull();
    });
});

describe('runningTrips', () => {
    const schedule: Schedule = {
        days: ['20261210', '20261211'],
        routes: ['r'],
        trips: { today: [600, 620, 0b10, 0], yesterday: [1430, 1460, 0b01, 0], weekend: [600, 620, 0, 0] },
    };

    it('places today\'s trips and yesterday\'s past midnight on today\'s clock', () => {
        expect(runningTrips(schedule, ['today', 'weekend'], clock(610), 0)).toEqual([{ tripId: 'today', offsetMins: 0 }]);
        expect(runningTrips(schedule, ['yesterday'], clock(10), 0)).toEqual([{ tripId: 'yesterday', offsetMins: -1440 }]);
    });
});
