import { VEHICLE_SEARCH } from '@/config/search';
import type { VehicleCollection, VehicleFeature } from '@/types';
import { SHARED_GROUND } from '@/config/map';
import { withoutTwinVehicles } from './twins';

/** A neighbouring network's vehicles, not tagged with it. */
export interface NetworkFleet {
    city: string;
    vehicles: VehicleCollection;
}

/** The number riders see on a vehicle: the last segment of ids like `service-0-8414` or `train-19227`. */
export const vehicleDisplayNumber = (vehicleId: string): string => vehicleId.slice(vehicleId.lastIndexOf('-') + 1);

/** Live vehicles whose number or full id equals the query. */
function searchVehicles(query: string, collection: VehicleCollection | null | undefined): VehicleFeature[] {
    const q = query.trim().toUpperCase();
    if (!collection || !VEHICLE_SEARCH.QUERY_SHAPE.test(q)) return [];

    const matches: VehicleFeature[] = [];
    for (const feature of collection.features) {
        const id = feature.properties.vehicle_id?.toUpperCase();
        if (!id || !feature.properties.gtfs_trip_id) continue;
        if (id === q || vehicleDisplayNumber(id) === q) {
            matches.push(feature);
            if (matches.length === VEHICLE_SEARCH.RESULT_LIMIT) break;
        }
    }
    return matches;
}

/**
 * `searchVehicles` in the selected region's fleet, then in the neighbours', whose matches carry their `city_slug`.
 * A vehicle found in both is listed once, as the region's.
 */
export function searchNetworkVehicles(query: string, own: VehicleCollection | null | undefined, neighbours: readonly NetworkFleet[]): VehicleFeature[] {
    const ownMatches = searchVehicles(query, own);
    const found = [...ownMatches];
    for (const { city, vehicles } of neighbours) {
        const matches = searchVehicles(query, vehicles).map(f => ({ ...f, properties: { ...f.properties, city_slug: city } }));
        // Only against the region's matches: a twin it numbers differently is not in the list.
        found.push(...withoutTwinVehicles({ ...vehicles, features: matches }, { ...vehicles, features: ownMatches }, SHARED_GROUND.TWIN_VEHICLE.radiusM)?.features ?? []);
    }
    return found.slice(0, VEHICLE_SEARCH.RESULT_LIMIT);
}
