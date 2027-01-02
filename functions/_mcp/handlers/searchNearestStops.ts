import { MCP_DEFAULTS } from "../../_core/config";
import { locationArg } from "../validation";
import { nearestStops, toMcpStop } from "../utils";

/** `search_nearest_stops`: the stops nearest to a point. */
export async function handleSearchNearestStops(
    args: Record<string, unknown>,
    resolvedCity: string
): Promise<unknown> {
    const location = locationArg(args);
    if (!location) {
        return { error: "Valid 'latitude' and 'longitude' numeric coordinates are required." };
    }
    const { lat, lon } = location;

    const radiusMeters = Number(args.radius_meters) || MCP_DEFAULTS.NEAREST_STOPS_RADIUS_M;
    const limit = Number(args.limit) || MCP_DEFAULTS.RESULT_LIMIT;
    const stopsInRadius = await nearestStops(resolvedCity, lat, lon, { radiusM: radiusMeters, limit });

    return {
        city: resolvedCity,
        search_location: { latitude: lat, longitude: lon },
        radius_meters: radiusMeters,
        count: Math.min(stopsInRadius.length, limit),
        stops: stopsInRadius.slice(0, limit).map(({ stop, distance }) => {
            const { stop_id, stop_name, platform_code, ...rest } = toMcpStop(stop);
            return { stop_id, stop_name, platform_code, distance_meters: Math.round(distance), ...rest };
        })
    };
}
