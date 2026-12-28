import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type * as GtfsRt from '../../../_core/gtfsRtTypes';
import type { Schedule, ScheduleTrip } from '../../../_feeds/gtfs/schedule';
import { TripRuns } from '../../../_feeds/gtfs/TripRuns';
import { getLocalClock } from '../../../_core/utils/time';
import type { MappingSchedule } from '../../gtfs/index/VehicleIndex';
import { KordisVehicleMapping } from './KordisVehicleMapping';

/** 2026-11-07 09:30 in Brno. */
const NOW = Date.parse('2026-11-07T08:30:00Z');
const RUNNING: ScheduleTrip = [540, 600, -1, 0];
const EVENING: ScheduleTrip = [1200, 1260, -1, 0];
const STARTS_SOON: ScheduleTrip = [575, 620, -1, 0];
const JUST_ENDED: ScheduleTrip = [500, 565, -1, 0];

const entity = (label: string, tripId: string): GtfsRt.IFeedEntity => ({
    id: `${label}_${tripId}`,
    vehicle: { trip: { tripId }, vehicle: { label }, timestamp: NOW / 1000 },
});

const aliases = (table: Record<string, string>) => new TripRuns({ runs: [], other: table });

const mappingSchedule = (trips: Record<string, ScheduleTrip>, tripAliases: TripRuns[]): MappingSchedule => ({
    schedule: { days: ['20261107'], routes: ['L1'], trips } satisfies Schedule,
    tripAliases,
    clock: getLocalClock('Europe/Prague', NOW),
});

const assigned = (entities: GtfsRt.IFeedEntity[], schedule: MappingSchedule) =>
    Object.fromEntries(new KordisVehicleMapping().assignAll(entities, schedule).map(({ entity, tripId }) => [entity.vehicle!.vehicle!.label, tripId]));

describe('KordisVehicleMapping.assignAll', () => {
    beforeEach(() => vi.useFakeTimers({ now: NOW }));
    afterEach(() => vi.useRealTimers());

    it('maps a feed lagging two exports behind through the older export', () => {
        const schedule = mappingSchedule(
            { '301': EVENING, '302': EVENING, '101': RUNNING, '102': RUNNING },
            [aliases({ '1': '301', '2': '302' }), aliases({ '1': '101', '2': '102' })],
        );
        expect(assigned([entity('7001', '1'), entity('7002', '2')], schedule)).toEqual({ '7001': '101', '7002': '102' });
    });

    // A recycled id running under its own numbering too is read in the numbering the rest of the feed is on.
    it('reads an ambiguous id in the export the feed-wide majority is on', () => {
        const schedule = mappingSchedule(
            { '1': RUNNING, '101': RUNNING, '102': RUNNING, '103': RUNNING },
            [aliases({}), aliases({ '1': '101', '2': '102', '3': '103' })],
        );
        expect(assigned([entity('7001', '1'), entity('7002', '2'), entity('7003', '3')], schedule))
            .toEqual({ '7001': '101', '7002': '102', '7003': '103' });
    });

    it('keeps the feed\'s own ids when as many vehicles run under them as under an older export', () => {
        const schedule = mappingSchedule(
            { '1': RUNNING, '2': RUNNING, '101': RUNNING, '103': RUNNING },
            [aliases({ '1': '101', '3': '103' })],
        );
        expect(assigned([entity('7001', '1'), entity('7002', '2'), entity('7003', '3')], schedule))
            .toEqual({ '7001': '1', '7002': '2', '7003': '103' });
    });

    it('does not move a vehicle onto another numbering\'s trip when the feed\'s reading names one out of service', () => {
        const schedule = mappingSchedule(
            { '101': RUNNING, '102': RUNNING, '303': EVENING, '9': [600, 660, -1, 0] },
            [aliases({ '1': '101', '2': '102', '3': '303' }), aliases({ '3': '9' })],
        );
        expect(assigned([entity('7001', '1'), entity('7002', '2'), entity('7003', '3')], schedule))
            .toEqual({ '7001': '101', '7002': '102' });
    });

    it('keeps a vehicle waiting for its trip under the numbering the feed is clearly on, over another numbering\'s running trip', () => {
        const schedule = mappingSchedule(
            { '1': RUNNING, '2': RUNNING, '3': RUNNING, '9': STARTS_SOON, '109': RUNNING },
            [aliases({ '9': '109' })],
        );
        expect(assigned([entity('7001', '1'), entity('7002', '2'), entity('7003', '3'), entity('7009', '9')], schedule))
            .toEqual({ '7001': '1', '7002': '2', '7003': '3', '7009': '9' });
    });

    it('lets a running trip win over a waiting one while the feed is split between numberings', () => {
        const schedule = mappingSchedule(
            { '1': RUNNING, '2': RUNNING, '103': RUNNING, '9': STARTS_SOON, '109': RUNNING },
            [aliases({ '3': '103', '9': '109' })],
        );
        expect(assigned([entity('7001', '1'), entity('7002', '2'), entity('7003', '3'), entity('7009', '9')], schedule))
            .toEqual({ '7001': '1', '7002': '2', '7003': '103', '7009': '109' });
    });

    it('keeps a vehicle on the trip it just ended under the numbering the feed is clearly on, over another numbering\'s running trip', () => {
        const schedule = mappingSchedule(
            { '1': RUNNING, '2': RUNNING, '3': RUNNING, '9': JUST_ENDED, '109': RUNNING },
            [aliases({ '9': '109' })],
        );
        expect(assigned([entity('7001', '1'), entity('7002', '2'), entity('7003', '3'), entity('7009', '9')], schedule))
            .toEqual({ '7001': '1', '7002': '2', '7003': '3', '7009': '9' });
    });

    it('lets a running trip win over one just ended while the feed is split between numberings', () => {
        const schedule = mappingSchedule(
            { '1': RUNNING, '2': RUNNING, '103': RUNNING, '9': JUST_ENDED, '109': RUNNING },
            [aliases({ '3': '103', '9': '109' })],
        );
        expect(assigned([entity('7001', '1'), entity('7002', '2'), entity('7003', '3'), entity('7009', '9')], schedule))
            .toEqual({ '7001': '1', '7002': '2', '7003': '103', '7009': '109' });
    });

    it('keeps a vehicle on its own trip an hour ahead under the numbering the feed is clearly on, over another numbering\'s running trip', () => {
        const schedule = mappingSchedule(
            { '1': RUNNING, '2': RUNNING, '10562': [630, 870, -1, 0], '15529': [630, 870, 0, 0], '9884': RUNNING },
            [aliases({ '15529': '9884' })],
        );
        expect(assigned([entity('7001', '1'), entity('7002', '2'), entity('21033', '10562'), entity('21033', '15529')], schedule))
            .toEqual({ '7001': '1', '7002': '2', '21033': '10562' });
    });

    it('hides a vehicle whose trip is not near now under the numbering the feed is clearly on', () => {
        const schedule = mappingSchedule(
            { '1': RUNNING, '2': RUNNING, '3': RUNNING, '104': RUNNING },
            [aliases({ '4': '104' })],
        );
        expect(assigned(['1', '2', '3', '4'].map((id) => entity(`700${id}`, id)), schedule))
            .toEqual({ '7001': '1', '7002': '2', '7003': '3' });
    });

    // An export next to one the static data lacks can win the votes by chance.
    it('does not commit to a numbering in which the vehicles\' own ids name different runs', () => {
        const other: ScheduleTrip = [530, 590, -1, 0];
        const schedule = mappingSchedule(
            { '1': RUNNING, '2': other, '3': RUNNING, '4': other, '109': RUNNING },
            [aliases({ '9': '109' })],
        );
        expect(assigned([entity('7001', '1'), entity('7001', '2'), entity('7003', '3'), entity('7003', '4'), entity('7009', '9')], schedule))
            .toMatchObject({ '7009': '109' });
    });

    it('counts yesterday\'s trips running past midnight when deciding the feed\'s numbering', () => {
        const AFTER_MIDNIGHT = Date.parse('2026-11-07T23:10:00Z');
        vi.setSystemTime(AFTER_MIDNIGHT);
        const late: ScheduleTrip = [1400, 1500, 1, 0];
        const schedule: MappingSchedule = {
            schedule: { days: ['20261107', '20261108'], routes: ['L1'], trips: { '101': late, '102': late, '103': late, '1': [5, 60, 2, 0] } },
            tripAliases: [aliases({ '1': '101', '2': '102', '3': '103' })],
            clock: getLocalClock('Europe/Prague', AFTER_MIDNIGHT),
        };
        const now = (label: string, tripId: string) => ({ ...entity(label, tripId), vehicle: { ...entity(label, tripId).vehicle, timestamp: AFTER_MIDNIGHT / 1000 } });
        expect(assigned([now('7001', '1'), now('7002', '2'), now('7003', '3')], schedule))
            .toEqual({ '7001': '101', '7002': '102', '7003': '103' });
    });

    it('confirms a vehicle whose own ids name one run, not one with a single id', () => {
        const schedule = mappingSchedule({ '1': RUNNING, '2': [540, 600, 0, 0], '3': RUNNING }, []);
        const result = new KordisVehicleMapping().assignAll([entity('7001', '1'), entity('7001', '2'), entity('7003', '3')], schedule);
        expect(result.map(({ tripId, confirmed }) => [tripId, confirmed])).toEqual([['1', true], ['3', false]]);
    });

    it('keeps a vehicle on the trip two of its entities name over one entity\'s running recycled id', () => {
        const schedule = mappingSchedule(
            { '1': RUNNING, '22065': [750, 810, -1, 0], '8323': RUNNING },
            [aliases({ '37399': '8323' }), aliases({ '9677': '22065' })],
        );
        expect(assigned([entity('7001', '1'), entity('7647', '9677'), entity('7647', '22065'), entity('7647', '37399')], schedule))
            .toEqual({ '7001': '1', '7647': '22065' });
    });

    it('keeps a vehicle waiting for its trip when most, though not two thirds, of the feed\'s ids read as its numbering', () => {
        const schedule = mappingSchedule(
            { '1': RUNNING, '2': RUNNING, '3': RUNNING, '104': RUNNING, '9': STARTS_SOON, '109': RUNNING },
            [aliases({ '4': '104', '9': '109' })],
        );
        expect(assigned(['1', '2', '3', '4', '9'].map((id) => entity(`700${id}`, id)), schedule))
            .toEqual({ '7001': '1', '7002': '2', '7003': '3', '7009': '9' });
    });
});

describe('KordisVehicleMapping.isInStep', () => {
    const LATER: ScheduleTrip = [700, 760, -1, 0];
    const LONG_ENDED: ScheduleTrip = [400, 460, -1, 0];
    const trips = { run: RUNNING, soon: STARTS_SOON, ended: JUST_ENDED, later: LATER, longEnded: LONG_ENDED };
    const inStep = (tripIds: string[], confirmed = false) =>
        new KordisVehicleMapping().isInStep(tripIds.map((tripId, i) => ({ entity: entity(`${i}`, tripId), tripId, confirmed })), mappingSchedule(trips, []));
    const fleet = (counts: Record<string, number>) => Object.entries(counts).flatMap(([tripId, n]) => Array<string>(n).fill(tripId));

    it('holds while most vehicles drive a trip running, about to start or just ended', () => {
        expect(inStep(fleet({ run: 10, soon: 4, ended: 4, longEnded: 6 }))).toBe(true);
    });

    // A feed on an export the static data lacks lands its recycled ids on trips hours away.
    it('fails when many vehicles are matched to trips that ended long ago', () => {
        expect(inStep(fleet({ run: 12, later: 8, longEnded: 8 }))).toBe(false);
    });

    // On holidays and before the morning peak many vehicles wait for a later trip.
    it('holds however many vehicles wait for a later trip', () => {
        expect(inStep(fleet({ run: 20, later: 40 }))).toBe(true);
    });

    it('holds for vehicles on long ended trips their own ids agree on', () => {
        expect(inStep(fleet({ run: 8, longEnded: 16 }), true)).toBe(true);
    });

    it('does not judge a fleet too small to tell', () => {
        expect(inStep(fleet({ longEnded: 10 }))).toBe(true);
    });
});
