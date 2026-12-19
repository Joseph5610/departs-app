import type { AppContinuation, AppStopConnection, AppVehicleDetail } from "../../../_core/types";
import type { ContinuationRow, LiveConnections, TripConnections } from "../../../_feeds/golemio/connections";
import { getPreviousDateString, toClockTime, type LocalClock } from "../../../_core/utils/time";
import { DAY_S, timeToSeconds } from "../../../../shared/time";
import { normalizeRouteType } from "../../../_core/utils/routeTypes";

const bitOf = (file: LiveConnections, dayStr: string): number => {
    const idx = file.days.indexOf(dayStr);
    return idx < 0 ? 0 : 1 << idx;
};

/**
 * The service day a trip occurrence belongs to. PID runs overnight trips on the previous day's
 * service with times past 24:00, so a stop time like `24:40:00` places it on the day before.
 */
function serviceDayBit(file: LiveConnections, trip: TripConnections, localDate: string, isPastMidnightTime: boolean): number {
    const today = bitOf(file, localDate);
    const yesterday = bitOf(file, getPreviousDateString(localDate));
    if (isPastMidnightTime && (trip.d & yesterday)) return yesterday;
    if (trip.d & today) return today;
    return trip.d & yesterday ? yesterday : 0;
}

const isPastMidnight = (time: string | null | undefined): boolean => !!time && timeToSeconds(time) >= DAY_S;

function toContinuation([tripId, line, routeType, headsign, departureTime]: ContinuationRow): AppContinuation {
    return { trip_id: tripId, line, type: normalizeRouteType(routeType), headsign, departure_time: toClockTime(departureTime) };
}

/** Sets onward connections on each stop of the trip and the continuation on its last stop. */
export function attachTripConnections(detail: AppVehicleDetail, file: LiveConnections | null, clock: LocalClock): void {
    const trip = file?.trips[detail.gtfs_trip_id];
    const features = detail.stop_times?.features;
    const lastStop = features?.at(-1);
    if (!file || !trip || !features || !lastStop) return;

    const lastTime = lastStop.properties.arrival_time;
    const runsPastMidnight = isPastMidnight(lastTime) && clock.secs < timeToSeconds(lastTime) - DAY_S;
    const bit = serviceDayBit(file, trip, clock.date, runsPastMidnight);

    for (const feature of features) {
        const rows = trip.out?.[String(feature.properties.stop_sequence)];
        if (!rows || !bit) continue;
        const connections: AppStopConnection[] = [];
        for (const [toTripId, line, routeType, headsign, departureTime, minTransferS, maxWaitS, dayFlags] of rows) {
            if (!(dayFlags & bit)) continue;
            connections.push({
                trip_id: toTripId,
                line,
                type: normalizeRouteType(routeType),
                headsign,
                departure_time: toClockTime(departureTime),
                delay: null,
                max_wait_s: maxWaitS,
                min_transfer_s: minTransferS,
            });
        }
        if (connections.length > 0) feature.properties.connections = connections;
    }

    if (trip.continues) lastStop.properties.continues_as = toContinuation(trip.continues);
}
