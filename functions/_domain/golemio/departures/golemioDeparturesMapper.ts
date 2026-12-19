import { AppDeparture, AppDepartureResponse } from "../../../_core/types";
import { GolemioDepartureItem } from "../../../_feeds/golemio/schemas/departures";
import { normalizeRouteType } from "../../../_core/utils/routeTypes";
import type { GtfsRoute } from "../../../_feeds/gtfs/gtfsData";
import type { GtfsDepartureTuple } from "../../../_feeds/gtfs/types";
import { boardConnections, boardRowOf } from "./boardConnections";

/**
 * Maps the raw array-of-arrays response from Golemio into a unified flat list of departures.
 * 
 * @param data Raw nested departure arrays
 * @param stopIds Array of requested stop IDs for reference
 * @returns Normalized departure response
 */
export function mapGolemioDepartures(
    data: GolemioDepartureItem[][],
    stopIds: string[],
    rows: ReadonlyMap<string, readonly GtfsDepartureTuple[]>,
    routes: Record<string, GtfsRoute>
): AppDepartureResponse {
    const departures: AppDeparture[] = [];

    if (Array.isArray(data)) {
        data.forEach((groupData, idx) => {
            if (Array.isArray(groupData)) {
                const originalStopId = stopIds[idx];
                groupData.forEach(item => {
                    const normalized = normalizeGolemioDeparture(item, rows, routes);
                    normalized.stopId = originalStopId;
                    departures.push(normalized);
                });
            }
        });
    }

    // By instant, not string: Golemio's local offsets change across DST, so strings mis-order that night.
    departures.sort((a, b) => Date.parse(a.timestamp) - Date.parse(b.timestamp));

    return { departures };
}

function normalizeGolemioDeparture(item: GolemioDepartureItem, rows: ReadonlyMap<string, readonly GtfsDepartureTuple[]>, routes: Record<string, GtfsRoute>): AppDeparture {
    const line = String(item.route?.short_name || '?').toUpperCase();
    const type = normalizeRouteType(item.route?.type || (['A', 'B', 'C'].includes(line) ? '1' : '0'));
    const isMetro = type === 'metro';
    const isTrain = type === 'train';

    let directionId: string | number | null | undefined = item.trip?.direction_id;

    if ((isMetro || isTrain) && item.stop?.id) {
        directionId = item.stop.id;
    }

    if (directionId === undefined || directionId === null) {
        directionId = item.trip?.direction_id ?? item.stop?.platform_code ?? item.trip?.headsign ?? '0';
    }

    const headsign = item.trip?.headsign || 'Unknown';
    const scheduledMs = Date.parse(item.departure.timestamp_scheduled);

    return {
        timestamp: item.departure.timestamp_predicted || item.departure.timestamp_scheduled,
        scheduled: item.departure.timestamp_scheduled,
        delay: typeof item.departure.delay_seconds === 'number' ? item.departure.delay_seconds : null,
        line,
        type,
        directionId: String(directionId),
        headsign,
        isCanceled: item.trip?.is_canceled || false,
        tripId: item.trip?.id,
        vehicleId: item.vehicle?.id ?? undefined,
        platform: item.stop?.platform_code || (isMetro && item.stop?.id ? item.stop.id.match(/Z\d+(\d)P?$/)?.[1] : undefined),
        is_wheelchair_accessible: item.vehicle?.is_wheelchair_accessible,
        is_air_conditioned: item.vehicle?.is_air_conditioned,
        ...boardConnections(boardRowOf(rows, item.stop?.id, item.trip?.id, scheduledMs), scheduledMs, routes)
    };
}
