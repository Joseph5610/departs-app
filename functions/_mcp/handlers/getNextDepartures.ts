import type { CityUseCases } from "../../_domain/useCases";
import { stringArg } from "../validation";
import type { McpContext } from "../types";
import { MCP_DEFAULTS } from "../../_core/config";
import { resolveStationByName, nearestStops, departureValuesOf, loadStopDepartures, withPlatformCodes, loadInfotexts, toMcpStopInfotexts, getMcpTimeContext, toMcpDeparture } from "../utils";

/**
 * Handles the 'get_next_departures' MCP tool invocation.
 * Fetches real-time departures from a stop ID, stop name search, or coordinates.
 * Includes inline stop notice banners (infotexts).
 *
 * @param args - Tool arguments containing `stop_id`, `stop_name`, `latitude`/`longitude`, `line`, `route_type`, `limit`, `city`.
 * @param ctx - Cloudflare Pages Function event context.
 * @param city - The target city's use-cases.
 * @param resolvedCity - Normalized city slug (a `CITY_REGISTRY` key).
 * @returns Departure board response with delay metadata and active infotexts.
 */
export async function handleGetNextDepartures(
    args: Record<string, unknown>,
    ctx: McpContext,
    city: CityUseCases,
    resolvedCity: string
): Promise<unknown> {
    let stopId = stringArg(args, 'stop_id');
    let stopNameResolved: string | undefined;
    /** The `stopId` departures are asked for, where it names more than the stop itself (a platform's station). */
    let departuresId: string | undefined;
    const limit = Number(args.limit) || MCP_DEFAULTS.RESULT_LIMIT;

    // Without a stop id, resolve it from the stop name, else from the nearest stop to the coordinates.
    if (!stopId && args.stop_name) {
        const station = await resolveStationByName(resolvedCity, String(args.stop_name));
        if (station) {
            stopId = station.stopIds;
            stopNameResolved = station.stopName;
        } else {
            return { error: `No stop found matching '${args.stop_name}' in ${resolvedCity}.` };
        }
    }

    if (!stopId && args.latitude !== undefined && args.longitude !== undefined) {
        const lat = Number(args.latitude);
        const lon = Number(args.longitude);
        if (!isNaN(lat) && !isNaN(lon)) {
            const closest = (await nearestStops(resolvedCity, lat, lon, { includeStations: true, limit: 1 }))[0];
            if (closest) {
                stopId = closest.stop.id;
                departuresId = closest.departuresId;
                stopNameResolved = closest.stop.name;
            }
        }
    }

    if (!stopId) {
        return { error: "Either 'stop_id', 'stop_name', or ('latitude' and 'longitude') must be provided." };
    }

    const [departures, infotexts] = await Promise.all([
        departureValuesOf(resolvedCity, departuresId ?? stopId).then(values => loadStopDepartures(ctx, city, values, args, limit))
            .then(rows => withPlatformCodes(resolvedCity, rows)),
        loadInfotexts(ctx, city, resolvedCity)
    ]);

    const nowMs = Date.now();
    const timeContext = getMcpTimeContext(resolvedCity, nowMs);

    return {
        city: resolvedCity,
        ...timeContext,
        stop_id: stopId,
        stop_name: stopNameResolved,
        count: departures.length,
        infotexts: toMcpStopInfotexts(infotexts, stopId),
        departures: departures.map((d) => toMcpDeparture(d, timeContext.timezone, nowMs))
    };
}
