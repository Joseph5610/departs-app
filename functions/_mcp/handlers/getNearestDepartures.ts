import type { CityUseCases } from "../../_domain/useCases";
import { locationArg } from "../validation";
import type { McpContext } from "../types";
import { MCP_DEFAULTS } from "../../_core/config";
import { nearestStops, loadStopDepartures, withPlatformCodes, loadInfotexts, toMcpStopInfotexts, getMcpTimeContext, toMcpDeparture } from "../utils";

/**
 * Handles the 'get_nearest_departures' MCP tool invocation.
 * Fetches departures for all stops within radius of user latitude and longitude.
 *
 * @param args - Tool arguments containing `latitude`, `longitude`, optional `radius_meters`, `line`, `route_type`, `limit`, `city`.
 * @param ctx - Cloudflare Pages Function event context.
 * @param city - The target city's use-cases.
 * @param resolvedCity - Normalized city slug (a `CITY_REGISTRY` key).
 * @returns Grouped departure boards for nearest stops with distance and active infotexts.
 */
export async function handleGetNearestDepartures(
    args: Record<string, unknown>,
    ctx: McpContext,
    city: CityUseCases,
    resolvedCity: string
): Promise<unknown> {
    const location = locationArg(args);
    if (!location) {
        return { error: "Valid 'latitude' and 'longitude' numeric coordinates are required." };
    }
    const { lat, lon } = location;

    const radiusMeters = Number(args.radius_meters) || MCP_DEFAULTS.NEAREST_DEPARTURES_RADIUS_M;
    const limit = Number(args.limit) || MCP_DEFAULTS.RESULT_LIMIT;
    const [inRadius, infotexts] = await Promise.all([
        nearestStops(resolvedCity, lat, lon, { radiusM: radiusMeters, limit: MCP_DEFAULTS.NEAREST_DEPARTURES_MAX_STOPS }),
        loadInfotexts(ctx, city, resolvedCity)
    ]);
    const nearby = inRadius.length > 0
        ? inRadius
        : await nearestStops(resolvedCity, lat, lon, { limit: MCP_DEFAULTS.NEAREST_DEPARTURES_FALLBACK_STOPS });

    const nowMs = Date.now();
    const timeContext = getMcpTimeContext(resolvedCity, nowMs);

    // Stops are independent, so fetch them in one wave; `nearby` is pre-sorted, so order is preserved.
    const settled = await Promise.all(nearby.map(async ({ stop, distance, departuresId }) => {
        const sId = stop.id;

        try {
            const departures = await withPlatformCodes(resolvedCity, await loadStopDepartures(ctx, city, [departuresId], args, limit));
            const stopInfotexts = toMcpStopInfotexts(infotexts, sId);
            if (departures.length === 0 && stopInfotexts.length === 0) return null;

            return {
                stop_id: sId,
                stop_name: stop.name,
                distance_meters: Math.round(distance),
                infotexts: stopInfotexts,
                departures: departures.map((d) => toMcpDeparture(d, timeContext.timezone, nowMs))
            };
        } catch (e) {
            console.error(`Failed to load departures for stop ${sId}:`, e);
            return null;
        }
    }));

    const nearestStopsResult = settled.filter((entry): entry is NonNullable<typeof entry> => entry !== null);

    return {
        city: resolvedCity,
        ...timeContext,
        search_location: { latitude: lat, longitude: lon },
        radius_meters: radiusMeters,
        stops_count: nearestStopsResult.length,
        ...(nearestStopsResult.length === 0 ? { message: `None of the ${nearby.length} nearest stops has an upcoming departure; service may not run here at this hour.` } : {}),
        nearest_stops: nearestStopsResult
    };
}
