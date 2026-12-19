import type { CityUseCases } from "../../_domain/useCases";
import { stringArg } from "../validation";
import type { McpContext } from "../types";
import { buildRequestContext, getMcpTimeContext } from "../utils";
import { ApiError } from "../../_core/errors";

/**
 * Handles the 'get_vehicle_detail' MCP tool invocation.
 * Retrieves detailed itinerary, stop schedule progress, and delay details for a vehicle/trip.
 * 
 * @param args - Tool arguments containing required `trip_id` and optional `vehicle_id` and `city`.
 * @param ctx - Cloudflare Pages Function event context.
 * @param city - The target city's use-cases.
 * @param resolvedCity - Normalized city slug (a `CITY_REGISTRY` key).
 * @returns Detailed vehicle itinerary and stop sequence schedule.
 */
export async function handleGetVehicleDetail(
    args: Record<string, unknown>,
    ctx: McpContext,
    city: CityUseCases,
    resolvedCity: string
): Promise<unknown> {
    const tripId = stringArg(args, 'trip_id') || stringArg(args, 'gtfs_trip_id');
    if (!tripId) {
        return { error: "Parameter 'trip_id' is required for vehicle detail." };
    }

    const searchParams: Record<string, string> = { tripId };
    if (args.vehicle_id) searchParams.vehicleId = String(args.vehicle_id);

    const detailCtx = buildRequestContext(ctx, searchParams);
    let detailData;
    try {
        detailData = await city.detail.getVehicleDetail(detailCtx);
    } catch (e) {
        if (e instanceof ApiError && e.status === 404) {
            return { error: `No trip '${tripId}' found in ${resolvedCity}. Take trip_id from get_next_departures or get_realtime_vehicles.` };
        }
        throw e;
    }

    return {
        city: resolvedCity,
        ...getMcpTimeContext(resolvedCity, Date.now()),
        trip_id: tripId,
        detail: detailData
    };
}
