import { describe, expect, it } from 'vitest';
import type { AppVehicleDetail } from '../../../_core/types';
import { applyTripDelay } from './tripDelayTimes';

const detail = (): AppVehicleDetail => ({
    gtfs_trip_id: 'VLAK-S9',
    is_static_fallback: true,
    stop_times: {
        type: 'FeatureCollection',
        features: [
            { type: 'Feature', geometry: null, properties: { stop_id: 'A', stop_sequence: 1, arrival_time: '14:11:00', departure_time: '14:11:00' } },
            { type: 'Feature', geometry: null, properties: { stop_id: 'B', stop_sequence: 2, arrival_time: '14:22:00', departure_time: '14:22:00' } },
        ],
    },
} as unknown as AppVehicleDetail);

const times = (d: AppVehicleDetail) => d.stop_times!.features.map(f => [f.properties.realtime_arrival_time, f.properties.realtime_departure_time]);

describe('applyTripDelay', () => {
    // A train with a TripUpdate but no position must not read as arrived on its timetable.
    it('shifts every stop by the trip delay when the update lists no stops', () => {
        const d = applyTripDelay(detail(), { delay: 960 });
        expect(d).toMatchObject({ delay: 960, has_trip_update: true });
        expect(times(d)).toEqual([['14:27:00', '14:27:00'], ['14:38:00', '14:38:00']]);
    });

    it('takes a stop\'s own delay over the trip\'s', () => {
        const d = applyTripDelay(detail(), { delay: 960, stops: new Map([['B', 1080]]) });
        expect(times(d)).toEqual([['14:27:00', '14:27:00'], ['14:40:00', '14:40:00']]);
    });

    it('marks a trip the update cancels', () => {
        expect(applyTripDelay(detail(), { delay: null, canceled: true }).state_position).toBe('canceled');
    });

    it('leaves the timetable as it is when the update states no delay', () => {
        const d = applyTripDelay(detail(), { delay: null });
        expect(d.delay).toBeUndefined();
        expect(d.has_trip_update).toBeUndefined();
        expect(times(d)).toEqual([[undefined, undefined], [undefined, undefined]]);
    });
});
