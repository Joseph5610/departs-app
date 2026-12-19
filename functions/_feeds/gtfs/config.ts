import { bucketOf } from "../../../shared/buckets";

/**
 * Configuration constants for the GTFS stack (Brno, Prešov, DÚK, Jihlava).
 */
export const GTFS_CONFIG = {
    /** Time windows for filtering departures */
    DEPARTURES_PAST_WINDOW_MS: 120 * 60 * 1000, // 2 hours
    DEPARTURES_FUTURE_WINDOW_MS: 3 * 60 * 60 * 1000, // 3 hours
    
    /** Window to resurrect departed vehicles if backend cache missed */
    DEPARTURES_RESURRECT_WINDOW_MS: 15 * 60 * 1000, // 15 mins

    /** Departures per board, a whole station included, soonest first. */
    DEPARTURE_LIMIT: 120,

    /**
     * Ceiling on the platforms one departures request may resolve to once parent stations are expanded.
     * GTFS-only: this stack fetches a file per distinct station bucket, so the expanded count is what
     * drives subrequests and JSON parsed. Golemio expands nothing and sends a single upstream call.
     */
    MAX_DEPARTURE_TARGET_STOPS: 200,

    /** Stale threshold for live vehicles */
    VEHICLES_STALE_THRESHOLD_MS: 10 * 60 * 1000, // 10 minutes

    /** TripUpdates delays older than this are dropped rather than shown as live, when the feed stops answering. */
    TRIP_UPDATES_MAX_AGE_MS: 5 * 60 * 1000,

    /**
     * When a vehicle may be matched to a trip: from `BEFORE_MINS` before its start to `AFTER_MINS` after
     * its end. A vehicle matched before the start waits for it (`before_track`), however early. Mirrors departs-data `SCHEDULE_MATCH_WINDOW`, which writes each trip to the `schedule/<HH>.json`
     * of every hour this span touches.
     */
    SCHEDULE_MATCH_WINDOW: { BEFORE_MINS: 240, AFTER_MINS: 240 },

    /** Delay threshold for a "before_track" vehicle to become "before_track_delayed" */
    BEFORE_TRACK_DELAY_THRESHOLD_SECS: 60,

    /** Files a stop's departures are hashed across (`departure_buckets/`). */
    DEPARTURE_BUCKET_COUNT: 1024,

    /** Files a trip's stops are hashed across (`trip_buckets/`). */
    TRIP_BUCKET_COUNT: 2048,

    /** Single trips' stops kept per isolate; each is a few KB, unlike the bucket it came from. */
    TRIP_STOPS_CACHE_MAX_ENTRIES: 256,
    /** Parsed trip buckets kept per isolate, so a vehicle build reading many trips of one parses it once. */
    TRIP_BUCKETS_CACHE_MAX_ENTRIES: 2,
    /** Stops' departure rows kept per isolate; a busy stop's rows run to tens of KB. */
    DEPARTURE_ROWS_CACHE_MAX_ENTRIES: 128,

    /** Stations' platform lists kept per isolate, read from the departure buckets. */
    STATION_PLATFORMS_CACHE_MAX_ENTRIES: 2048,
    /** Departure buckets just read, so a board's station lookup and its rows parse a bucket once. */
    RECENT_BUCKETS_MAX_ENTRIES: 4,
    RECENT_BUCKETS_TTL_MS: 30_000,

    /** `tracks/<HH>.json`, where each trip should be, for networks whose feed names no trip (DÚK, Jihlava). */
    TRACKS: {
        /** Track files store coordinates as integers at this scale; mirrors TRACK_COORD_SCALE in departs-data. */
        COORD_SCALE: 1_000_000,
        HOURS_PER_DAY: 24,
        /** Hour files an isolate keeps decoded; each is a few hundred kilobytes. */
        HOURS_CACHED: 4,
        /** Hour files one request may load: the hour it runs in, plus those its waiting vehicles start in. */
        HOURS_PER_REQUEST: 3,
        /** Trips of another hour read from their own buckets before that hour's file, forty times a bucket's size, is loaded instead. */
        STRAGGLERS_PER_HOUR: 8,
        /** How long an hour that failed to load is left alone, so one bad response is not retried per request. */
        FAILURE_TTL_MS: 60_000,
        /** Trip buckets one request may read when the hour file is missing; the subrequest limit is 50. */
        BUCKETS_PER_REQUEST: 30,
    },
} as const;

/*
 * File addressing for the static data sets the Worker reads. Each is a contract with the
 * departs-data build script: change one side and the Worker requests files that do not exist.
 * Route shapes are read by the app itself (`TRIP_SHAPES_CONFIG` in src/config/data.ts).
 */

/** departure_buckets/<bucket>.json, hashed by the stop's parent station so a station's platforms share one file. */
export function departuresBucketId(stopId: string, parentOf: ReadonlyMap<string, string>): string {
    return bucketOf(parentOf.get(stopId) ?? stopId, GTFS_CONFIG.DEPARTURE_BUCKET_COUNT);
}

/** trip_buckets/<bucket>.json */
export function tripBucketId(tripId: string): string {
    return bucketOf(tripId, GTFS_CONFIG.TRIP_BUCKET_COUNT);
}
