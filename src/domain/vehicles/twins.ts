import type { TripTwin, VehicleCollection, VehicleFeature, VehicleProperties } from '@/types';
import { calculateDistance, hasPosition } from '@/lib/geo';
import { getOrCreate } from '@/lib/memoize';
import { SHARED_GROUND } from '@/config/map';
import type { NetworkFleet } from './search';

type LineFields = Pick<VehicleProperties, 'route_type' | 'route_short_name'>;

const lineKey = (v: LineFields) => `${v.route_type}|${String(v.route_short_name ?? '').toUpperCase()}`;

const byLine = (features: readonly VehicleFeature[]): Map<string, VehicleFeature[]> => {
    const index = new Map<string, VehicleFeature[]>();
    for (const f of features) getOrCreate(index, lineKey(f.properties), (): VehicleFeature[] => []).push(f);
    return index;
};

/**
 * `other` without the vehicles `own` already shows (PID and DÚK both list the regional lines between them): of one
 * line, the nearest two within `radiusM` are one vehicle, then the nearest two of the rest. Heading and delay are not
 * compared: a position minutes old lies before a bend, and the networks' delays of one bus differ by up to half an hour.
 * Returns `other` itself when none is left out.
 */
export function withoutTwinVehicles(other: VehicleCollection | null, own: VehicleCollection | null | undefined, radiusM: number): VehicleCollection | null {
    if (!other?.features.length || !own?.features.length) return other;
    const ownByLine = byLine(own.features);
    const near: Array<{ mine: VehicleFeature; theirs: VehicleFeature; distance: number }> = [];
    for (const theirs of other.features) {
        const at = theirs.geometry?.coordinates;
        if (!hasPosition(at)) continue;
        for (const mine of ownByLine.get(lineKey(theirs.properties)) ?? []) {
            if (!hasPosition(mine.geometry?.coordinates)) continue;
            const distance = calculateDistance(at, mine.geometry.coordinates);
            if (distance <= radiusM) near.push({ mine, theirs, distance });
        }
    }
    const paired = new Set<VehicleFeature>();
    for (const { mine, theirs } of near.sort((a, b) => a.distance - b.distance)) {
        if (!paired.has(mine) && !paired.has(theirs)) paired.add(mine).add(theirs);
    }
    return paired.size === 0 ? other : { ...other, features: other.features.filter(f => !paired.has(f)) };
}

/** The selected network's vehicles with each neighbour's (`overlay`, by `city_slug`) appended, less those shown already; `own` itself when there are none. */
export function withNeighbourVehicles(own: VehicleCollection | null | undefined, overlay: VehicleCollection | null): VehicleCollection | null {
    const byNetwork = new Map<string | undefined, VehicleFeature[]>();
    for (const f of overlay?.features ?? []) getOrCreate(byNetwork, f.properties.city_slug, (): VehicleFeature[] => []).push(f);
    let shown = own ?? null;
    for (const features of byNetwork.values()) {
        const others = withoutTwinVehicles({ ...overlay!, features }, shown, SHARED_GROUND.TWIN_VEHICLE.radiusM);
        if (others?.features.length) shown = shown ? { ...shown, features: [...shown.features, ...others.features] } : others;
    }
    return shown;
}

/** Another network's vehicle that may be the open one, `distanceM` from it. */
export interface TwinCandidate extends TripTwin { distanceM: number }

/**
 * The other networks' vehicles of the open one's line, nearest first, `limit` at most: `joinTrips` tells by the timetable
 * which one it is, so any distance will do (a network may show a train where it last heard of it).
 */
export function twinCandidates(vehicle: LineFields, pos: readonly number[] | null | undefined, fleets: readonly NetworkFleet[], limit: number): TwinCandidate[] {
    if (!hasPosition(pos)) return [];
    const key = lineKey(vehicle);
    const found: TwinCandidate[] = [];
    for (const { city, vehicles } of fleets) {
        for (const { geometry, properties } of vehicles.features) {
            if (!properties.gtfs_trip_id || lineKey(properties) !== key || !hasPosition(geometry?.coordinates)) continue;
            found.push({ city, tripId: properties.gtfs_trip_id, vehicleId: properties.vehicle_id ?? null, distanceM: calculateDistance(pos, geometry.coordinates) });
        }
    }
    return found.sort((a, b) => a.distanceM - b.distanceM).slice(0, limit);
}
