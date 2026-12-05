import type { AppVehicleDetail } from "../../../_core/types";
import type { TripDelay } from "../../../_core/gtfsRtDecode";
import { addSecondsToTime } from '../../../../shared/time';

/**
 * A trip's TripUpdate delay over its timetable, for a trip whose vehicle sends no position: each stop takes
 * the delay the update gives there, else the trip's, as its departure on the board does; a cancelled trip says so.
 */
export function applyTripDelay(detail: AppVehicleDetail, tripDelay: TripDelay): AppVehicleDetail {
    const features = detail.stop_times?.features;
    if (tripDelay.delay !== null) {
        detail.delay = tripDelay.delay;
        detail.has_trip_update = true;
    }
    if (tripDelay.canceled) detail.state_position = 'canceled';
    if (!features) return detail;
    for (const f of features) {
        const delay = tripDelay.stops?.get(f.properties.stop_id) ?? tripDelay.delay;
        if (delay === null) continue;
        f.properties.realtime_arrival_time = addSecondsToTime(f.properties.arrival_time, delay) || f.properties.arrival_time;
        f.properties.realtime_departure_time = addSecondsToTime(f.properties.departure_time, delay) || f.properties.departure_time;
    }
    return detail;
}
