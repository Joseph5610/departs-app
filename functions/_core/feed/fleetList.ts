import type { AppFleetField, AppVehicleFeature, AppVehicleProperties, LiveVehicleExtras, LiveVehicleFeature } from '../types';
import { FLEET_LIST } from '../config';

const roundCoordinate = (degrees: number) => Math.round(degrees * FLEET_LIST.COORDINATE_SCALE) / FLEET_LIST.COORDINATE_SCALE;

/** Whole degrees. The app reads 0 as "no heading", so a heading just off north becomes 360. */
const roundBearing = (bearing: number | null) => (bearing ? Math.round(bearing) || 360 : bearing);

/** A vehicle as `/vehicles` lists it: the one place that decides what every client downloads on each poll. */
export function listedVehicle({ geometry, properties: p }: LiveVehicleFeature, fleetFields: readonly AppFleetField[]): AppVehicleFeature {
    const properties: AppVehicleProperties = {
        vehicle_id: p.vehicle_id ?? null,
        gtfs_trip_id: p.gtfs_trip_id,
        route_short_name: p.route_short_name,
        route_type: p.route_type,
        bearing: roundBearing(p.bearing),
        delay: p.delay,
        state_position: p.state_position ?? 'unknown',
    };
    for (const field of fleetFields) properties[field] = p[field];
    return {
        type: 'Feature',
        geometry: geometry && { type: 'Point', coordinates: [roundCoordinate(geometry.coordinates[0]), roundCoordinate(geometry.coordinates[1])] },
        properties,
    };
}

/** What `listedVehicle` leaves out and a detail, a board or MCP reads; null when there is nothing. */
export function unlistedExtras({ properties: p }: LiveVehicleFeature, fleetFields: readonly AppFleetField[]): LiveVehicleExtras | null {
    const extras: LiveVehicleExtras = {
        origin_timestamp: fleetFields.includes('origin_timestamp') ? undefined : p.origin_timestamp,
        last_stop_id: fleetFields.includes('last_stop_id') ? undefined : p.last_stop_id,
        trip_headsign: p.trip_headsign,
        last_stop_sequence: p.last_stop_sequence ?? undefined,
        run_number: p.run_number,
        vehicle_descriptor: p.vehicle_descriptor,
    };
    return Object.values(extras).some(value => value !== undefined) ? extras : null;
}
