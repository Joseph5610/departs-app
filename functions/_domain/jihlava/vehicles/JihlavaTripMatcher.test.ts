import { describe, expect, it } from 'vitest';
import type { GtfsRoute } from '../../../_feeds/gtfs/gtfsData';
import type { Schedule } from '../../../_feeds/gtfs/schedule';
import type { TripCalls } from '../../../_feeds/gtfs/stopTimes';
import type { LocalClock } from '../../../_core/utils/time';
import { toReport, type JihlavaVehicleReport } from '../../../_feeds/jihlava/jihlavaVehicleFeed';
import { assignTrips, isAtReportedStop, matchJihlavaTrip } from './JihlavaTripMatcher';
import { knownStopsOfReport } from './JihlavaVehicleSource';

const clock: LocalClock = { date: '20261211', previousDate: '20261210', secs: 605 * 60, mins: 605 };

const schedule: Schedule = {
    days: ['20261211'],
    routes: ['765101', '765104'],
    trips: {
        '1-765101-1': [600, 620, 1, 0],
        '2-765101-1': [600, 620, 1, 0],
        '1-765104-1': [600, 620, 1, 1],
    },
};
const routes: Record<string, GtfsRoute> = { 765101: { name: 'A', type: 'trolleybus' }, 765104: { name: 'D', type: 'trolleybus' } };

const timesFor = (lastStopId: string, lat: number[]): TripCalls => ({
    stopIds: ['3-1', '4-2', lastStopId],
    arrivalSecs: [600 * 60, 610 * 60, 620 * 60],
    departureSecs: [600 * 60, 610 * 60, 620 * 60],
    coords: lat.map(at => [15.59, at]),
});
const trips: Record<string, TripCalls> = {
    // Both A trips run the same street at the same time, towards different termini.
    '1-765101-1': timesFor('2-1', [49.40, 49.405, 49.41]),
    '2-765101-1': timesFor('6-2', [49.40, 49.405, 49.41]),
    '1-765104-1': timesFor('1-1', [49.40, 49.405, 49.41]),
};
const timesOf = async (tripId: string) => trips[tripId] ?? null;
// ELP 1 is Dopravní podnik's arrival stop, merged into station 2.
const elpStations = new Map([[1, '2'], [2, '2'], [3, '3'], [6, '6']]);

const report = (patch: Partial<JihlavaVehicleReport>): JihlavaVehicleReport => ({
    vehicleId: '11', lineName: 'A', delaySecs: 0, latitude: 49.4025, longitude: 15.59, bearing: 0,
    lastStop: 3, lastName: 'Masarykovo nám.horní', lastPost: 1, speed: 20, finalStop: 1, finalName: 'Dopravní podnik', kind: 'trolejbus', isWaiting: false, ...patch,
});

describe('matchJihlavaTrip', () => {
    it('matches the line\'s running trip towards the reported destination, through merged stops', async () => {
        expect((await matchJihlavaTrip(report({}), schedule, routes, elpStations, timesOf, clock))?.tripId).toBe('1-765101-1');
        expect((await matchJihlavaTrip(report({ finalStop: 6 }), schedule, routes, elpStations, timesOf, clock))?.tripId).toBe('2-765101-1');
    });

    it('matches by line name, whatever its case', async () => {
        expect((await matchJihlavaTrip(report({ lineName: 'd' }), schedule, routes, elpStations, timesOf, clock))?.tripId).toBe('1-765104-1');
    });

    it('matches a vehicle still at the first stop after its departure time', async () => {
        const late: LocalClock = { ...clock, secs: 621 * 60, mins: 621 };
        expect((await matchJihlavaTrip(report({ latitude: 49.40, lastStop: 3 }), schedule, routes, elpStations, timesOf, late))?.tripId).toBe('1-765101-1');
        expect(await matchJihlavaTrip(report({ latitude: 49.40, lastStop: 5 }), schedule, routes, elpStations, timesOf, late)).toBeNull();
    });

    it('matches by the reported last stop and the time when the position stands still far off', async () => {
        const later: LocalClock = { ...clock, secs: 614 * 60, mins: 614 };
        expect((await matchJihlavaTrip(report({ latitude: 49.50, lastStop: 4 }), schedule, routes, elpStations, timesOf, later))?.tripId).toBe('1-765101-1');
        expect(await matchJihlavaTrip(report({ latitude: 49.50, lastStop: 4, delaySecs: -30 * 60 }), schedule, routes, elpStations, timesOf, later)).toBeNull();
    });

    // Line 9 runs on to Chlumova, a stretch its timetable leaves out, so no trip ends at the reported terminus.
    it('matches a trip due at the exact reported platform when none ends at the reported terminus', async () => {
        const later: LocalClock = { ...clock, secs: 614 * 60, mins: 614 };
        const pastTerminus = report({ lineName: 'D', latitude: 49.50, lastStop: 4, finalStop: 6 });
        expect((await matchJihlavaTrip({ ...pastTerminus, lastPost: 2 }, schedule, routes, elpStations, timesOf, later))?.tripId).toBe('1-765104-1');
        expect(await matchJihlavaTrip({ ...pastTerminus, lastPost: 1 }, schedule, routes, elpStations, timesOf, later)).toBeNull();
    });

    it('tells the directions of a station apart by the platform when the destination is unknown', async () => {
        // Station 2 holds post 1 of the trip ending there and post 2 of the one leaving it.
        const both: Record<string, TripCalls> = { ...trips, '1-765101-1': { ...trips['1-765101-1']!, stopIds: ['3-1', '2-1', '9-1'] }, '2-765101-1': { ...trips['2-765101-1']!, stopIds: ['3-2', '2-2', '9-2'] } };
        const bothOf = async (tripId: string) => both[tripId] ?? null;
        const unknown = report({ latitude: 49.50, lastStop: 2, finalStop: null });
        expect((await matchJihlavaTrip({ ...unknown, lastPost: 2 }, schedule, routes, elpStations, bothOf, clock))?.tripId).toBe('2-765101-1');
        expect((await matchJihlavaTrip({ ...unknown, lastPost: 1 }, schedule, routes, elpStations, bothOf, clock))?.tripId).toBe('1-765101-1');
    });

    it('matches the trip a vehicle waits for at its first stop, the layer naming that trip\'s destination already', async () => {
        const waits: Schedule = { ...schedule, trips: { ...schedule.trips, '3-765101-1': [625, 645, 1, 0] } };
        const withNext: Record<string, TripCalls> = { ...trips, '3-765101-1': { ...timesFor('6-2', [49.40, 49.405, 49.41]), stopIds: ['2-1', '4-2', '6-2'], arrivalSecs: [625 * 60, 635 * 60, 645 * 60], departureSecs: [625 * 60, 635 * 60, 645 * 60] } };
        const nextOf = async (tripId: string) => withNext[tripId] ?? null;
        const waiting = report({ latitude: 49.50, lastStop: 2, finalStop: 6, speed: 0 });
        expect((await matchJihlavaTrip(waiting, waits, routes, elpStations, nextOf, clock))?.tripId).toBe('3-765101-1');
        expect(await matchJihlavaTrip(waiting, waits, routes, elpStations, nextOf, { ...clock, secs: 590 * 60, mins: 590 })).toBeNull();
        expect((await matchJihlavaTrip({ ...waiting, speed: 20 }, waits, routes, elpStations, nextOf, clock))?.tripId).not.toBe('3-765101-1');
    });

    it('matches a vehicle of the waiting layer to the trip leaving when that layer says', async () => {
        const waits: Schedule = { ...schedule, trips: { ...schedule.trips, '3-765101-1': [625, 645, 1, 0], '4-765101-1': [640, 660, 1, 0] } };
        const next = (start: number): TripCalls => ({ ...timesFor('6-2', [49.40, 49.405, 49.41]), stopIds: ['2-1', '4-2', '6-2'], arrivalSecs: [start * 60, (start + 10) * 60, (start + 20) * 60], departureSecs: [start * 60, (start + 10) * 60, (start + 20) * 60] });
        const withNext: Record<string, TripCalls> = { ...trips, '3-765101-1': next(625), '4-765101-1': next(640) };
        const nextOf = async (tripId: string) => withNext[tripId] ?? null;
        const waiting = report({ isWaiting: true, lastStop: 2, finalStop: 6, speed: 122 });
        expect((await matchJihlavaTrip({ ...waiting, delaySecs: -35 * 60 }, waits, routes, elpStations, nextOf, clock))?.tripId).toBe('4-765101-1');
        expect((await matchJihlavaTrip({ ...waiting, delaySecs: -20 * 60 }, waits, routes, elpStations, nextOf, clock))?.tripId).toBe('3-765101-1');
        expect(await matchJihlavaTrip({ ...waiting, delaySecs: -28 * 60 }, waits, routes, elpStations, nextOf, clock)).toBeNull();
    });

    it('matches nothing for a line without a timetable', async () => {
        expect(await matchJihlavaTrip(report({ lineName: 'X' }), schedule, routes, elpStations, timesOf, clock)).toBeNull();
    });
});

describe('assignTrips', () => {
    const match = (report: JihlavaVehicleReport, taken: ReadonlySet<string>) =>
        matchJihlavaTrip(report, schedule, routes, elpStations, timesOf, clock, taken);

    it('leaves a trip two vehicles match to the surer one and matches the other again without it', async () => {
        const onTime = report({ vehicleId: '11' });
        const farOff = report({ vehicleId: '12', lastStop: null, latitude: 49.4030 });
        const trips = await assignTrips([farOff, onTime], match);
        expect(trips.map(trip => trip?.tripId ?? null)).toEqual([null, '1-765101-1']);
    });
});

describe('toReport', () => {
    it('reads a live layer feature, delay in seconds', () => {
        const attributes = { carnum: 11, linka: 'A', delayinmins: 2, latitude: 49.41, longitude: 15.59, azimut: 225, laststopid: 13, finalstopid: 2, konecna: 'Dopravní podnik', typ: 'trolejbus' };
        expect(toReport({ attributes })).toMatchObject({ vehicleId: '11', lineName: 'A', delaySecs: 120, bearing: 225, finalStop: 2, kind: 'trolejbus', isWaiting: false });
        expect(toReport({ attributes }, true)).toMatchObject({ isWaiting: true });
    });

    it('skips a feature without a position', () => {
        expect(toReport({ attributes: { carnum: 11, linka: 'A', latitude: 0, longitude: 0 } })).toBeNull();
    });
});

describe('isAtReportedStop', () => {
    const atStop = timesFor('2-1', [49.40, 49.405, 49.41]);

    it('holds for a halted vehicle beside the platform it reports as its last', () => {
        expect(isAtReportedStop(report({ lastStop: 4, lastPost: 2, speed: 0, latitude: 49.4052 }), atStop)).toBe(true);
    });

    it('does not hold while it moves, away from that platform, or at another post', () => {
        expect(isAtReportedStop(report({ lastStop: 4, lastPost: 2, speed: 12, latitude: 49.4052 }), atStop)).toBe(false);
        expect(isAtReportedStop(report({ lastStop: 4, lastPost: 2, speed: 0, latitude: 49.4075 }), atStop)).toBe(false);
        expect(isAtReportedStop(report({ lastStop: 4, lastPost: 1, speed: 0, latitude: 49.4052 }), atStop)).toBe(false);
    });

    it('holds at either call of a platform a loop trip serves twice', () => {
        const loop = { ...atStop, stopIds: ['4-2', '3-1', '4-2'] };
        expect(isAtReportedStop(report({ lastStop: 4, lastPost: 2, speed: 0, latitude: 49.41 }), loop)).toBe(true);
    });
});

describe('knownStopsOfReport', () => {
    it('names the last reached stop and the destination as their stations', () => {
        expect(knownStopsOfReport(report({ lastStop: 3, lastName: 'Ke Skalce', finalStop: 1, finalName: 'Dopravní podnik' }), elpStations)).toEqual([
            { id: '3', name: 'Ke Skalce' },
            { id: '2', name: 'Dopravní podnik' },
        ]);
    });

    it('names a destination once when the vehicle stands at its station', () => {
        expect(knownStopsOfReport(report({ lastStop: 2, lastName: 'Dopravní podnik', finalStop: 1 }), elpStations)).toEqual([{ id: '2', name: 'Dopravní podnik' }]);
    });
});
