import { describe, expect, it } from 'vitest';
import type { GtfsDepartureTuple } from './types';
import { openDepartureBucket, type OldDepartureBucketFile } from './departureBucket';
import { rowsInBucket } from './departureRows';

const MON = Date.parse('2026-10-18T22:00:00Z');
const TUE = Date.parse('2026-10-19T22:00:00Z');
const MIN = 60_000;

/** An old bucket: its `$stations` lists sit beside the rows, which the type cannot spell. */
const oldBucket = (data: object) => openDepartureBucket(data as OldDepartureBucketFile);

const row: GtfsDepartureTuple = ['trip-1', 'route-1', 'Otrokovice', 1_796_383_560_000, 0, 0];

describe('openDepartureBucket', () => {
    // The file departs-data `scripts/lib/departure-buckets.test.ts` writes: change both together.
    const bucket = openDepartureBucket({
        days: [MON, TUE],
        routes: ['L1', 'L2'],
        headsigns: ['Centrum', 'Nádraží'],
        stations: { U1: ['A', 'B'] },
        stops: { A: '["t1,t2",[0,0,480,3,0,1,1,1450.5,1,3],{"0":{"feeders":[["f",1,475,60,120]],"continues":["t9","L3","3","Lesná","08:30:00"]}}]' },
    });

    it('gives a stop its departures on every day they run, soonest first', () => {
        const continues = ['t9', 'L3', '3', 'Lesná', '08:30:00'];
        expect(bucket.rowsOf('A')).toEqual([
            ['t1', 'L1', 'Centrum', MON + 480 * MIN, 0, 0, { feeders: [['f', 'L2', MON + 475 * MIN, 60, 120]], continues }],
            ['t2', 'L2', 'Nádraží', MON + 1450.5 * MIN, 1, 1],
            ['t1', 'L1', 'Centrum', TUE + 480 * MIN, 0, 0, { feeders: [['f', 'L2', TUE + 475 * MIN, 60, 120]], continues }],
        ]);
    });

    it('lists a departure after midnight among the next day\'s', () => {
        const rows = openDepartureBucket({ days: [MON, TUE], routes: ['L1'], headsigns: ['X'], stations: {}, stops: { A: '["early,late",[0,0,20,3,0,0,0,1450,3,0]]' } }).rowsOf('A');
        expect(rows?.map(r => [r[0], r[3]])).toEqual([['early', MON + 20 * MIN], ['late', TUE + 10 * MIN], ['early', TUE + 20 * MIN], ['late', TUE + 1450 * MIN]]);
    });

    it('reads published minutes back to the second', () => {
        const rows = openDepartureBucket({ days: [MON], routes: ['L1'], headsigns: ['X'], stations: {}, stops: { A: '["t",[0,0,480.333,1,0]]' } }).rowsOf('A');
        expect(rows?.[0][3]).toBe(MON + 480 * MIN + 20_000);
    });
});

describe('rowsInBucket', () => {
    const bucket = oldBucket({ $stations: { STCZ36145: ['VLAK-CZ36145', 'VLAK-CZ36146'] }, 'VLAK-CZ36145': [row] });

    it('gives a filed platform its rows, and none to one filed without departures', () => {
        const rows = rowsInBucket(bucket, ['VLAK-CZ36145', 'VLAK-CZ36146']);
        expect(rows.get('VLAK-CZ36145')).toEqual([row]);
        expect(rows.get('VLAK-CZ36146')).toEqual([]);
    });

    // A platform asked without its station is looked up in its own hash's bucket; holding that miss hid its rows for hours.
    it('leaves a platform the bucket does not file unknown, not empty', () => {
        expect(rowsInBucket(bucket, ['VLAK-CZ35956']).get('VLAK-CZ35956')).toBeUndefined();
    });

    it('takes a bucket without station lists at its word', () => {
        expect(rowsInBucket(oldBucket({ U1Z1: [row] }), ['U1Z2']).get('U1Z2')).toEqual([]);
    });
});
