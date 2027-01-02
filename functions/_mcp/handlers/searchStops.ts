import { MCP_DEFAULTS } from "../../_core/config";
import { findStopsByName, toMcpStop } from "../utils";

/** `search_stops`: stops by name or id. */
export async function handleSearchStops(
    args: Record<string, unknown>,
    resolvedCity: string
): Promise<unknown> {
    const limit = Number(args.limit) || MCP_DEFAULTS.RESULT_LIMIT;
    const filtered = await findStopsByName(resolvedCity, String(args.query || ""), limit);

    return {
        city: resolvedCity,
        query: args.query,
        count: filtered.length,
        stops: filtered.map(toMcpStop)
    };
}
