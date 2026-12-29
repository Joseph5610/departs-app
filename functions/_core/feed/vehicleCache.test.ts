import { describe, expect, it } from 'vitest';
import type { AppFleetField, LiveVehicleFeature, LiveVehicleProperties } from '../types';
import { CachedFleet } from './vehicleCache';

const LISTED = { vehicle_id: '811', gtfs_trip_id: 'trip-1', route_short_name: '491', route_type: 'bus', bearing: 106, delay: 60, state_position: 'on_track' } as const;
const EXTRAS = {
    origin_timestamp: '2026-12-19T11:59:50.000Z', last_stop_id: 'U1Z1', trip_headsign: 'Ústí nad Labem', last_stop_sequence: 4, run_number: 7,
    vehicle_descriptor: { operator: 'Doprava Ústeckého kraje', is_wheelchair_accessible: true },
};

const feature = (properties: Partial<LiveVehicleProperties> = {}, coordinates: [number, number] = [13.86633, 50.67918]): LiveVehicleFeature => ({
    type: 'Feature', geometry: { type: 'Point', coordinates }, properties: { ...LISTED, ...properties },
});

const build = (features: LiveVehicleFeature[], fleetFields: AppFleetField[] = [], plates?: Record<string, string>) =>
    CachedFleet.of({ collection: { type: 'FeatureCollection', features, last_updated: '2026-12-19T12:00:00.000Z' }, fleetFields, plates }, 1);

/** The build as another isolate reads it back from the edge. */
const reread = (fleet: CachedFleet) => new CachedFleet(fleet.builtAt, fleet.stored, fleet.listedLength, fleet.lastUpdated, fleet.feedEtag);

const answer = (fleet: CachedFleet, status = 'ok') => JSON.parse(new TextDecoder().decode(fleet.answerBytes(status)));
const answeredProperties = (fleet: CachedFleet) => answer(fleet).features[0].properties;

describe('the fleet every client polls', () => {
    it('lists the same fields for every network, whatever else is known of a vehicle', () => {
        const fleet = build([feature({ ...EXTRAS, route_id: 'route-1' })], [], { '811': '1AB 2345' });
        expect(answer(fleet)).toEqual({
            type: 'FeatureCollection',
            features: [{ type: 'Feature', geometry: { type: 'Point', coordinates: [13.86633, 50.67918] }, properties: LISTED }],
            last_updated: '2026-12-19T12:00:00.000Z',
            status: 'ok',
        });
    });

    it('adds only the fields the network asks for', () => {
        const known = feature({ ...EXTRAS, route_id: 'route-1' });
        expect(answeredProperties(build([known], ['route_id']))).toEqual({ ...LISTED, route_id: 'route-1' });
        expect(answeredProperties(build([known], ['origin_timestamp', 'last_stop_id'])))
            .toEqual({ ...LISTED, origin_timestamp: EXTRAS.origin_timestamp, last_stop_id: EXTRAS.last_stop_id });
    });

    it('rounds positions to six decimals and headings to whole degrees', () => {
        const [listed] = answer(build([feature({ bearing: 158.55075132909712 }, [16.61241912841797, 49.19124221801758])])).features;
        expect(listed.geometry.coordinates).toEqual([16.612419, 49.191242]);
        expect(listed.properties.bearing).toBe(159);
    });

    // The app draws no direction arrow for 0.
    it('keeps a heading just off north apart from no heading', () => {
        expect(answeredProperties(build([feature({ bearing: 0.3 })])).bearing).toBe(360);
        expect(answeredProperties(build([feature({ bearing: 0 })])).bearing).toBe(0);
        expect(answeredProperties(build([feature({ bearing: null })])).bearing).toBeNull();
    });

    it('is answered the same from the edge copy, with the status of the moment', () => {
        const fleet = build([feature(EXTRAS)]);
        expect(answer(reread(fleet))).toEqual(answer(fleet));
        expect(answer(reread(fleet), 'stale').status).toBe('stale');
        expect(fleet.answerBytes('ok')).toBe(fleet.answerBytes('ok'));
    });
});

describe('what details and boards read of a stored fleet', () => {
    it('is each vehicle\'s own extras and the plates, read back from the edge', () => {
        const fleet = reread(build([feature(), feature({ ...EXTRAS, vehicle_id: '812' })], [], { '812': '1AB 2345' }));
        expect(fleet.collection.features.map(f => f.properties)).toEqual([LISTED, { ...LISTED, ...EXTRAS, vehicle_id: '812' }]);
        expect(fleet.plates).toEqual({ '812': '1AB 2345' });
    });

    it('survives a re-stamp, which only moves the read time', () => {
        const fleet = reread(build([feature(EXTRAS)])).restamped('2026-12-19T12:00:10.000Z');
        expect(fleet.collection).toMatchObject({ last_updated: '2026-12-19T12:00:10.000Z', features: [{ properties: EXTRAS }] });
        expect(answer(fleet).last_updated).toBe('2026-12-19T12:00:10.000Z');
        expect(fleet.plates).toEqual({});
    });
});
