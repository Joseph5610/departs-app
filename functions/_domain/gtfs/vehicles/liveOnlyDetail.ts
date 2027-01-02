import type { AppVehicleDetail, CityRequestContext } from '../../../_core/types';
import { ApiError } from '../../../_core/errors';
import { GAP_STOP_ID } from '../../../../shared/api';
import { clockTimeIn } from '../../../../shared/time';
import type { VehiclesService } from '../../vehicles/VehiclesService';
import type { VehicleDetailUseCase } from '../../useCases';

/** A stop the live feed names for a vehicle no timetable trip is known for: its last reached or final one. */
export interface KnownStop {
    id: string;
    name: string;
    arrivalMs?: number | null;
    departureMs?: number | null;
}

/** The known stops of a vehicle's live report, in travel order; empty when it has none. */
export type KnownStopsOf = (vehicleId: string) => Promise<KnownStop[]>;

/**
 * Detail for a vehicle the static data has no trip for: its live state and the stops its feed names,
 * each after a gap marking the unknown part of the route. Null when the vehicle is not in the fleet.
 */
export async function liveOnlyDetail(
    vehicles: VehiclesService,
    timezone: string,
    vehicleId: string | null,
    tripId: string | null,
    knownStopsOf: KnownStopsOf
): Promise<AppVehicleDetail | null> {
    const collection = await vehicles.getCachedMappedVehicles();
    const feature = collection.features.find(f =>
        (vehicleId && f.properties.vehicle_id === vehicleId) || (tripId && f.properties.gtfs_trip_id === tripId)
    );
    if (!feature?.properties.vehicle_id) return null;

    const localTime = (ms: number | null | undefined) => (ms == null ? '' : clockTimeIn(timezone, ms));
    const stops = await knownStopsOf(feature.properties.vehicle_id);
    const features = stops.flatMap((stop, i) => [
        { id: i === 0 ? `${GAP_STOP_ID}-start` : GAP_STOP_ID, name: '...' },
        stop,
    ]).map((stop, i) => ({
        type: 'Feature' as const,
        properties: {
            stop_id: stop.id,
            stop_name: stop.name,
            stop_sequence: i + 1,
            arrival_time: localTime('arrivalMs' in stop ? stop.arrivalMs : null),
            departure_time: localTime('departureMs' in stop ? stop.departureMs : null),
        },
    }));

    return { ...feature.properties, geometry: feature.geometry, stop_times: { features } };
}

/**
 * The timetable's detail, and for a vehicle it does not cover the live-only one, since the vehicle still
 * has a live position.
 */
export class LiveOnlyFallbackDetail implements VehicleDetailUseCase {
    constructor(
        private readonly timetable: VehicleDetailUseCase,
        private readonly vehicles: VehiclesService,
        private readonly timezone: string,
        private readonly knownStopsOf: KnownStopsOf
    ) {}

    async getVehicleDetail(ctx: CityRequestContext): Promise<AppVehicleDetail> {
        try {
            return await this.timetable.getVehicleDetail(ctx);
        } catch (error) {
            if (!(error instanceof ApiError) || error.status !== 404) throw error;
            const { searchParams } = ctx.url;
            const detail = await liveOnlyDetail(this.vehicles, this.timezone, searchParams.get('vehicleId'), searchParams.get('tripId'), this.knownStopsOf);
            if (!detail) throw error;
            return detail;
        }
    }
}
