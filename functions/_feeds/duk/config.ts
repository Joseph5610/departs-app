/**
 * Configuration for Ústecký kraj (DÚK): static data built from the national JDF
 * export (departs-data `build-duk.mjs`) plus the Portabo realtime traffic feed.
 */
export const DUK_CONFIG = {
    /** Track files store coordinates as integers at this scale; mirrors TRACK_COORD_SCALE in departs-data. */
    TRACK_COORD_SCALE: 1_000_000,
    HOURS_PER_DAY: 24,
    /** Hour files an isolate keeps decoded; each is a few hundred kilobytes. */
    TRACK_HOURS_CACHED: 4,
    /** Hour files one request may load: the hour it runs in, plus those its waiting vehicles start in. */
    TRACK_HOURS_PER_REQUEST: 3,
    /** Trips of another hour read from their own buckets before that hour's file, forty times a bucket's size, is loaded instead. */
    TRACK_STRAGGLERS_PER_HOUR: 8,
    /** How long an hour that failed to load is left alone, so one bad response is not retried per request. */
    TRACK_FAILURE_TTL_MS: 60_000,
    /** Trip buckets one request may read when the hour file is missing; the subrequest limit is 50. */
    TRACK_BUCKETS_PER_REQUEST: 30,
    /** Width of a CIS JŘ line number; the feed reports it as an unpadded integer. */
    LINE_NUMBER_LENGTH: 6,

    /** A vehicle this close to where its reported trip should be now is on that trip. */
    TRIP_FIT_M: 1_500,
    /** Otherwise it is on the line's trip running now towards its final stop that is at most this far off. */
    RUNNING_TRIP_FIT_M: 1_000,
    /** How long before its first or after its last stop a trip still counts as running. */
    SCHEDULE_FIT_MARGIN_S: 600,

    /** A feed time further ahead of now than this is a broken clock, not a newer position. */
    MAX_CLOCK_SKEW_MS: 120_000,
    /** Portabo drops a source for minutes at a time (DPmÚL, ~3 min); a vehicle missing from a read is kept this long past its own last report. */
    MISSING_REPORT_HOLD_MS: 300_000,

    /** Minimum distance before a heading is derived towards a stop or from movement. */
    BEARING_MIN_MOVE_M: 15,
    BEARING_CACHE_MAX_ENTRIES: 1024,
    /** Beyond this from a leg of its trip a vehicle is off it, so the leg says nothing about heading or progress. */
    MAX_ROUTE_DISTANCE_M: 300,
    /** Within this of a stop a vehicle is at it, whatever the legs around it say. */
    AT_STOP_RADIUS_M: 40,
    /** How much closer to another leg than to the one out of its reported stop a vehicle must be to be placed there. */
    APPROACH_LEG_MARGIN_M: 50,
    /** Stops ahead of the reported one the feed may have missed. */
    MAX_SKIPPED_STOPS: 2,

    /** Node id -> stop name file of the static data; mirrors STATION_NAMES_FILE in departs-data. */
    STATION_NAMES_FILE: 'feed_index/station_names.json',
    /** How long the Portabo station names used for headsigns are kept. */
    STATION_NAMES_TTL_MS: 3_600_000,

    /** Departures requested per station board. */
    BOARD_DEPARTURE_COUNT: 20,
    BOARD_CACHE_MAX_ENTRIES: 256,
    /** A board older than this is refreshed; a busy station costs Portabo seconds, so the refresh runs behind the answer. */
    BOARD_FRESH_MS: 10_000,
    /** Past this the board is dropped and the next reader waits for a fresh one. */
    BOARD_MAX_STALE_MS: 120_000,
    /** As the other upstreams (ApiClient's default); under the app's 10 s request timeout. */
    BOARD_TIMEOUT_MS: 8_500,
    /** A request waits this long for Portabo's board, then fails; a retry still finishes in the background. */
    BOARD_ANSWER_DEADLINE_MS: 8_500,
    /** Portabo's catch-all platform, which carries no platform of its own. */
    VIRTUAL_POST: 999,
    /** Code of the platform (the virtual post) a node's city lines are published at; mirrors CITY_POST_CODE in departs-data. */
    CITY_POST_CODE: 'MHD',
    /** Board post that asks Portabo for every platform of a station. */
    WHOLE_STATION_POST: '0',
    /** Posts from here on are Portabo's rail and ferry stops, not numbered bus platforms. */
    FIRST_UNNUMBERED_POST: 90,
    /** Attempts per board fetch; Portabo occasionally fails a single request. */
    BOARD_FETCH_ATTEMPTS: 2,
    /** How far apart, in minutes, a board departure and its timetable trip may be when heading the same way. */
    LINK_TOLERANCE_MINS: 2,
    /** Board direction of trips ending at the stop; these arrive rather than depart. */
    TERMINATING_DIRECTION: 'konečná zastávka',
    /** Board note marking a trip run with a step-free vehicle. */
    STEP_FREE_NOTE: 'bezbariérově přístupným vozidlem',
    /** The feed's train reference: kind and train number, then the feed's own serial (`Os-6414-1073`). */
    FEED_TRAIN_PATTERN: /^([A-Za-z]+)-(\d+)(?:-|$)/,
    /** Trains are timetable trips `<numbers>-rail-<variant>`; mirrors RAIL_TRIP_LINE in departs-data. */
    TRAIN_TRIP_LINE: 'rail',
    /** Joins the numbers a train runs under in its trip id; mirrors RAIL_TRIP_NUMBER_SEPARATOR in departs-data. */
    TRIP_NUMBER_SEPARATOR: '_',
    /** Portabo's health check, relative to the feed's base URL. */
    HEALTH_PATH: '../_health',
    HEALTH_TTL_MS: 15_000,
    /** The health check only labels the live pill; a slow one must not hold the vehicles answer. */
    HEALTH_TIMEOUT_MS: 1_500,
    /** Health check sources whose vehicles are known, as the key the app names them by; others are ignored. */
    HEALTH_SOURCES: { 'DPMUL-API': 'usti_city', 'DUK-API': 'duk_regional' } as Record<string, string>,
    /** Portabo `Traction` codes; 0 means unknown and defers to the timetable. */
    TRACTION_ROUTE_TYPES: new Map<number, string>([[1, 'tram'], [2, 'trolleybus'], [3, 'bus'], [5, 'train'], [6, 'ferry']]),
} as const;
