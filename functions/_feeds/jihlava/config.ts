/**
 * Configuration for Jihlava (DPMJ): static data built from the national JDF export and the city's stop
 * layer (departs-data `build-jihlava.ts`), with live positions from the city's ArcGIS layer.
 */
export const JIHLAVA_CONFIG = {
    /** Fields read from the live layer; it carries no trip or timestamp, only line, destination and delay. */
    VEHICLE_FIELDS: ['carnum', 'linka', 'delayinmins', 'latitude', 'longitude', 'azimut', 'laststopid', 'finalstopid', 'konecna', 'typ', 'lastpostid', 'posledni', 'speed'],
    /** How long a read of the live layer is shared; the layer refreshes about every 10 s. */
    FEED_TTL_MS: 10_000,
    /** ELP stop id -> station id file of the static data; mirrors ELP_STATIONS_FILE in departs-data. */
    ELP_STATIONS_FILE: 'feed_index/elp_stations.json',
    ELP_STATIONS_TTL_MS: 3_600_000,
    /** The layer's vehicle kinds, for vehicles no timetable trip is found for. */
    VEHICLE_TYPES: new Map<string, string>([['trolejbus', 'trolleybus'], ['autobus', 'bus']]),

    /** How long before its first or after its last stop a trip still counts as running. */
    SCHEDULE_FIT_MARGIN_S: 600,
    /** A vehicle is on the line's trip towards its destination whose timetable puts it at most this far off. */
    RUNNING_TRIP_FIT_M: 1_000,
    /** How many minutes the delay-shifted timetable may put a trip off the stretch after the vehicle's reported last stop. */
    LAST_STOP_FIT_MIN: 15,
    /** A vehicle at the first stop of its line's trip towards its destination waits for it when it leaves within this many minutes. */
    WAITING_TRIP_LEAD_MIN: 30,
    /** A halted vehicle this close to the platform it reports as its last stands at it. */
    AT_STOP_M: 50,
} as const;
