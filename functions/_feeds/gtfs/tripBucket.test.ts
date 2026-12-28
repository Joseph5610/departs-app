import { describe, expect, it } from 'vitest';
import { tripInBucket, type TripBucketFile } from './tripBucket';

const DAYS = ['20261019', '20261020'];

// The file departs-data `scripts/lib/trip-buckets.test.ts` writes: change both together.
const file: TripBucketFile = {
    days: DAYS,
    stops: [['A', 'Stop A', '100', 16.6, 49.1], ['B', 'Stop B', null]],
    trips: { t1: '[480,490,3,"L1",[0,480,0,1,2.5,0.5,0,7,0],[1],{"1":{"connections":[["t2","L2","Lesná","08:05:00",60,120,2]]},"2":{"continues_as":["t3","L3","3","Bystrc","08:15:00"]}}]' },
};

const oldFile = {
    $days: DAYS,
    $trips: { t1: [480, 490, 3, 'L1'] },
    t1: [
        { stop_id: 'A', name: 'Stop A', arrival_time: '08:00:00', departure_time: '08:00:00', lat: 49.1, lon: 16.6, zone_id: '100', is_request_stop: false },
        { stop_id: 'B', name: 'Stop B', arrival_time: '08:02:30', departure_time: '08:03:00', zone_id: null, is_request_stop: true, connections: [['t2', 'L2', 'Lesná', '08:05:00', 60, 120, 2]] },
        { stop_id: 'A', name: 'Stop A', arrival_time: '08:10:00', departure_time: '08:10:00', lat: 49.1, lon: 16.6, zone_id: '100', is_request_stop: false, continues_as: ['t3', 'L3', '3', 'Bystrc', '08:15:00'] },
    ],
};

describe('tripInBucket', () => {
    it('unpacks a trip\'s calls, with its window, days and route', () => {
        const { stations, service } = tripInBucket(file, 't1');
        expect(service).toEqual({ days: DAYS, window: [480, 490, 3], routeId: 'L1' });
        expect(stations).toMatchObject([
            { id: 'A', name: 'Stop A', sequence: 1, arrival_time: '08:00:00', departure_time: '08:00:00', coordinates: [16.6, 49.1], zone_id: '100', is_request_stop: false },
            { id: 'B', sequence: 2, arrival_time: '08:02:30', departure_time: '08:03:00', coordinates: [0, 0], zone_id: null, is_request_stop: true, connections: [['t2', 'L2', 'Lesná', '08:05:00', 60, 120, 2]] },
            { id: 'A', sequence: 3, arrival_time: '08:10:00', continues_as: ['t3', 'L3', '3', 'Bystrc', '08:15:00'] },
        ]);
    });

    it('reads the older format the same', () => {
        expect(tripInBucket(oldFile, 't1')).toEqual(tripInBucket(file, 't1'));
    });

    it('keeps hours past midnight, and rounds published minutes back to the second', () => {
        const late = { ...file, trips: { t: '[1450,1451,1,"",[0,1450.333,0,0,0.333,0]]' } };
        const { stations, service } = tripInBucket(late, 't');
        expect(stations.map(s => s.arrival_time)).toEqual(['24:10:20', '24:10:40']);
        expect(service?.routeId).toBeUndefined();
    });

    it('is empty for a trip the bucket does not list', () => {
        expect(tripInBucket(file, 'toString')).toEqual({ stations: [], service: null });
        expect(tripInBucket(oldFile, 't9')).toEqual({ stations: [], service: null });
    });
});
