import { describe, expect, it } from 'vitest';
import type { TripCalls } from '../../../_feeds/gtfs/stopTimes';
import { runningTrips, type Schedule } from '../../../_feeds/gtfs/schedule';
import type { LocalClock } from '../../../_core/utils/time';
import { closestRunningTrip, distanceFromSchedule, runsNow } from './scheduleFit';

const clock = (mins: number): LocalClock => ({ date: '20261211', previousDate: '20261210', secs: mins * 60, mins });

/** A trip due north from (49.40, 15.59) to (49.41, 15.59), leaving `startMins`, ten minutes per leg. */
const timesFor = (startMins: number, lastStopId = 'B'): TripCalls => ({
    stopIds: ['A', 'M', lastStopId],
    arrivalSecs: [startMins * 60, (startMins + 10) * 60, (startMins + 20) * 60],
    departureSecs: [startMins * 60, (startMins + 10) * 60, (startMins + 20) * 60],
    coords: [[15.59, 49.40], [15.59, 49.405], [15.59, 49.41]],
});

const trips: Record<string, TripCalls> = { early: timesFor(600), late: timesFor(630), elsewhere: timesFor(600, 'C') };
const timesOf = async (tripId: string) => trips[tripId] ?? null;
const options = { marginSecs: 600, maxDistanceM: 1_000 };
const at = (lat: number, delaySecs: number | null = null) => ({ latitude: lat, longitude: 15.59, delaySecs });

describe('distanceFromSchedule', () => {
    it('measures from the leg the timetable puts the trip on now', () => {
        expect(distanceFromSchedule(at(49.4025), { tripId: 'early', offsetMins: 0 }, trips.early, clock(605), 600)).toBeLessThan(1);
    });

    it('shifts the timetable by the delay', () => {
        expect(distanceFromSchedule(at(49.4025, 600), { tripId: 'early', offsetMins: 0 }, trips.early, clock(615), 600)).toBeLessThan(1);
    });

    it('is null for a trip not running now', () => {
        expect(distanceFromSchedule(at(49.4025), { tripId: 'late', offsetMins: 0 }, trips.late, clock(605), 300)).toBeNull();
    });
});

describe('runsNow', () => {
    // A vehicle whose trip fails this is never measured, so it may only fail where the distance is null.
    it('holds exactly while the trip can be measured, the delay and margin included', () => {
        const trip = { tripId: 'early', offsetMins: 0 };
        for (const delaySecs of [null, 600]) {
            for (const mins of [594, 595, 600, 610, 625, 626, 635, 636]) {
                const measured = distanceFromSchedule(at(49.4025, delaySecs), trip, trips.early, clock(mins), 300) !== null;
                expect(runsNow(at(49.4025, delaySecs), trip, [600, 620], clock(mins), 300)).toBe(measured);
            }
        }
    });

    it("places yesterday's run past midnight on today's clock", () => {
        const night = { tripId: 'night', offsetMins: -1440 };
        expect(runsNow(at(49.4025), night, [1430, 1450], clock(5), 0)).toBe(true);
        expect(runsNow(at(49.4025), night, [1430, 1450], clock(1435), 0)).toBe(false);
    });
});

describe('closestRunningTrip', () => {
    const candidates = [{ tripId: 'early', offsetMins: 0 }, { tripId: 'late', offsetMins: 0 }];

    it('picks the trip whose timetable is nearest the vehicle', async () => {
        // At 10:25 the early trip is at its end, the late one has not left yet.
        expect((await closestRunningTrip(at(49.4099), candidates, timesOf, clock(625), options))?.tripId).toBe('early');
        expect((await closestRunningTrip(at(49.4001), candidates, timesOf, clock(625), options))?.tripId).toBe('late');
    });

    it('keeps only trips ending at the reported destination', async () => {
        const all = [{ tripId: 'elsewhere', offsetMins: 0 }, ...candidates];
        expect((await closestRunningTrip(at(49.4025), all, timesOf, clock(605), options, id => id === 'C'))?.tripId).toBe('elsewhere');
    });

    it('finds none beyond the distance limit', async () => {
        expect(await closestRunningTrip(at(49.45), candidates, timesOf, clock(605), options)).toBeNull();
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
