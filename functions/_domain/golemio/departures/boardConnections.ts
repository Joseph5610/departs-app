import type { AppContinuation, AppDepartureFeeder } from '../../../_core/types';
import type { GtfsRoute } from '../../../_feeds/gtfs/gtfsData';
import type { GtfsDepartureTuple } from '../../../_feeds/gtfs/types';
import { mapContinuation } from '../../../_feeds/gtfs/continuations';
import { GOLEMIO_CONFIG } from '../../../_feeds/golemio/config';
import { departuresBucketId } from '../../../_feeds/gtfs/config';
import { parseStopRequest } from '../../../../shared/stopIds';
import { mapFeeders } from '../../gtfs/departures/departuresMapper';

/**
 * The platforms whose timetable rows a board reads, each with the station it names; a platform asked for without
 * its station has none. Only the first `BOARD_BUCKETS_PER_REQUEST` buckets are read, so a large request stays
 * under the subrequest limit and shows the rest without connections.
 */
export function boardPlatforms(values: readonly string[]): { platformIds: string[]; parentOf: Map<string, string> } {
    const parentOf = new Map<string, string>();
    const platformIds: string[] = [];
    const buckets = new Set<string>();
    for (const value of values) {
        const { station, parts } = parseStopRequest(value);
        for (const part of parts) {
            const parent = station && part !== station ? station : undefined;
            const bucket = departuresBucketId(part, parent ? new Map([[part, parent]]) : new Map());
            if (!buckets.has(bucket)) {
                if (buckets.size >= GOLEMIO_CONFIG.BOARD_BUCKETS_PER_REQUEST) continue;
                buckets.add(bucket);
            }
            platformIds.push(part);
            if (parent) parentOf.set(part, parent);
        }
    }
    return { platformIds, parentOf };
}

/** Whether any of the rows names a feeder, whose line needs the routes. */
export function hasFeeders(rows: ReadonlyMap<string, readonly GtfsDepartureTuple[]>): boolean {
    for (const list of rows.values()) for (const row of list) if (row[6]?.feeders?.length) return true;
    return false;
}

/** A Golemio departure's timetable row: its trip's at its platform, the one scheduled closest to it within the match window. */
export function boardRowOf(
    rows: ReadonlyMap<string, readonly GtfsDepartureTuple[]>,
    stopId: string | undefined,
    tripId: string | undefined,
    scheduledMs: number
): GtfsDepartureTuple | undefined {
    if (!stopId || !tripId) return undefined;
    let best: GtfsDepartureTuple | undefined;
    for (const row of rows.get(stopId) ?? []) {
        if (row[0] !== tripId) continue;
        const gap = Math.abs(row[3] - scheduledMs);
        if (gap <= GOLEMIO_CONFIG.BOARD_ROW_MATCH_MS && (!best || gap < Math.abs(best[3] - scheduledMs))) best = row;
    }
    return best;
}

/** The feeders a departure waits for and the trip it continues as, from its timetable row. */
export function boardConnections(
    row: GtfsDepartureTuple | undefined,
    scheduledMs: number,
    routes: Record<string, GtfsRoute>
): { connections?: AppDepartureFeeder[]; continues_as?: AppContinuation } {
    const extras = row?.[6];
    if (!extras) return {};
    return {
        ...(extras.feeders?.length ? { connections: mapFeeders(extras.feeders, scheduledMs, routes) } : {}),
        ...(extras.continues ? { continues_as: mapContinuation(extras.continues) } : {}),
    };
}
