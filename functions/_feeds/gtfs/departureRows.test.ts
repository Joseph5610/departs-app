import { describe, expect, it } from 'vitest';
import type { GtfsDepartureTuple } from './types';
import { rowsInBucket, type DepartureBucket } from './departureRows';

/** A bucket as departs-data writes it: its `$stations` lists sit beside the rows, which the type cannot spell. */
const fileBucket = (data: object) => data as DepartureBucket;

const row: GtfsDepartureTuple = ['trip-1', 'route-1', 'Otrokovice', 1_796_383_560_000, 0, 0];

describe('rowsInBucket', () => {
    const bucket = fileBucket({ $stations: { STCZ36145: ['VLAK-CZ36145', 'VLAK-CZ36146'] }, 'VLAK-CZ36145': [row] });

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
        expect(rowsInBucket({ U1Z1: [row] }, ['U1Z2']).get('U1Z2')).toEqual([]);
    });
});
