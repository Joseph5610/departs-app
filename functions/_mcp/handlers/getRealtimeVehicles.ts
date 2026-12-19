import type { CityUseCases } from "../../_domain/useCases";
import type { McpContext } from "../types";
import { MCP_DEFAULTS } from "../../_core/config";
import { buildRequestContext } from "../utils";
import { isInView, vehicleView } from "../../../shared/vehicleView";

/**
 * Handles the 'get_realtime_vehicles' MCP tool invocation.
 * Retrieves live vehicle positions, current delays, line names, and headsigns.
 * 
 * @param args - Tool arguments containing optional `line`, `min_delay`, `limit`, and `city`.
 * @param ctx - Cloudflare Pages Function event context.
 * @param city - The target city's use-cases.
 * @param resolvedCity - Normalized city slug (a `CITY_REGISTRY` key).
 * @returns Real-time vehicle positions with delay status in minutes and seconds.
 */
export async function handleGetRealtimeVehicles(
    args: Record<string, unknown>,
    ctx: McpContext,
    city: CityUseCases,
    resolvedCity: string
): Promise<unknown> {
    const limit = Number(args.limit) || MCP_DEFAULTS.VEHICLES_LIMIT;

    // No bounds filter — the path already scopes to the city, and CityConfig.bounds frames the map view,
    // not the fleet; applying it dropped every regional vehicle outside the centre.
    const vehiclesData = await city.vehicles.getVehicles(buildRequestContext(ctx));

    let vehicles = vehiclesData?.features || [];
    const lineView = args.line ? vehicleView(null, [String(args.line).trim()], null) : null;
    if (lineView) vehicles = vehicles.filter(v => isInView(lineView, v));

    if (args.min_delay !== undefined) {
        const minDelay = Number(args.min_delay);
        vehicles = vehicles.filter((v) => {
            const delaySec = v.properties?.delay ?? 0;
            return (delaySec / 60) >= minDelay;
        });
    }

    return {
        city: resolvedCity,
        total_vehicles: vehicles.length,
        vehicles: vehicles.slice(0, limit).map((v) => {
            const props = v.properties || {};
            return {
                vehicle_id: props.vehicle_id,
                gtfs_trip_id: props.gtfs_trip_id,
                line: props.route_short_name,
                headsign: props.trip_headsign,
                delay_seconds: props.delay ?? null,
                delay_minutes: props.delay != null ? Math.round((props.delay) / 60 * 10) / 10 : null,
                coordinates: v.geometry?.coordinates || null
            };
        })
    };
}
