import type { AppFleetField, AppVehicleFeature, AppVehicleProperties, LiveVehicleFeature, LiveVehicleProperties } from '../types';
import { FLEET_LIST } from '../config';

const roundCoordinate = (degrees: number) => Math.round(degrees * FLEET_LIST.COORDINATE_SCALE) / FLEET_LIST.COORDINATE_SCALE;

/** Whole degrees. The app reads 0 as "no heading", so a heading just off north becomes 360. */
const roundBearing = (bearing: number | null) => (bearing ? Math.round(bearing) || 360 : bearing);

/**
 * A vehicle as `/vehicles` lists it, the one place that decides what every client downloads on each poll, and
 * the `rest` the server knows of it.
 */
export function splitVehicle({ geometry, properties }: LiveVehicleFeature, fleetFields: readonly AppFleetField[]): { listed: AppVehicleFeature; rest: Partial<LiveVehicleProperties> } {
    const { vehicle_id = null, gtfs_trip_id, route_short_name, route_type, bearing, delay, state_position = 'unknown', ...rest } = properties;
    const listed: AppVehicleProperties = { vehicle_id, gtfs_trip_id, route_short_name, route_type, bearing: roundBearing(bearing), delay, state_position };
    for (const field of fleetFields) {
        listed[field] = rest[field];
        delete rest[field];
    }
    return {
        listed: {
            type: 'Feature',
            geometry: geometry && { type: 'Point', coordinates: [roundCoordinate(geometry.coordinates[0]), roundCoordinate(geometry.coordinates[1])] },
            properties: listed,
        },
        rest,
    };
}
