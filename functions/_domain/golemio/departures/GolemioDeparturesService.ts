import type { AppDepartureResponse, CityRequestContext } from "../../../_core/types";
import type { DeparturesUseCase } from "../../useCases";
import { ERROR_MESSAGES } from "../../../_core/config";
import { ApiError } from "../../../_core/errors";
import { getDepartureBoards } from "../../../_feeds/golemio/departures";
import { mapGolemioDepartures } from "./golemioDeparturesMapper";
import { parseDeparturesQuery } from "../../../_core/schemas";
import { requestParts } from '../../../../shared/stopIds';
import type { CityConfig } from "../../../_core/cityConfig";
import { getDepartureRows } from "../../../_feeds/gtfs/departureRows";
import { getGtfsRoutes } from "../../../_feeds/gtfs/gtfsData";
import { boardPlatforms, hasFeeders } from "./boardConnections";
import { GOLEMIO_CONFIG } from "../../../_feeds/golemio/config";
import { byRequest, stopGroups } from "./stopGroups";

/** Prague departure boards: Golemio's boards for the requested platforms, each platform asked for on its own, with PID connections. */
export class GolemioDeparturesService implements DeparturesUseCase {
    constructor(private readonly city: CityConfig) {}

    /**
     * Fetches departures for a given stop, processes and normalizes the data,
     * including deduplicating metro trains and formatting line metadata.
     * 
     * @returns {Promise<AppDepartureResponse>} Normalized departures response
     * @throws {ApiError} If stopId is missing or upstream fetch fails
     */
    async getDepartures(ctx: CityRequestContext): Promise<AppDepartureResponse> {
        const { stopId: rawStopIds } = parseDeparturesQuery(ctx.url.searchParams);
        const stopIds = rawStopIds.filter((id): id is string => !!id);

        if (stopIds.length === 0) {
            throw new ApiError(ERROR_MESSAGES.MISSING_PARAMS, 400);
        }

        const { groups, requestOf } = stopGroups(stopIds.map(requestParts), GOLEMIO_CONFIG.MAX_STOP_GROUPS);
        const { platformIds, parentOf } = boardPlatforms(stopIds);
        const [boards, rows] = await Promise.all([
            getDepartureBoards(ctx.env, groups),
            getDepartureRows(this.city, platformIds, parentOf),
        ]);
        const routes = hasFeeders(rows) ? (await getGtfsRoutes(this.city)).routes : {};
        return mapGolemioDepartures(byRequest(boards, requestOf, stopIds.length), stopIds, rows, routes);
    }
}
