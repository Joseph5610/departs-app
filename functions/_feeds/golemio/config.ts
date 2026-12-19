/** Golemio-specific constants. Kept out of shared apiUtils intentionally. */
export const GOLEMIO_CONFIG = {
    BASE_URL: 'https://api.golemio.cz',
    TIMEZONE: 'Europe/Prague',
    /** Departures per stop group Golemio answers; it rejects more than 24. */
    DEPARTURE_LIMIT: 24,
    /** Stop groups one request may hold: each platform is its own group up to this, so a station is not cut at 24 departures. */
    MAX_STOP_GROUPS: 60,
    DEPARTURE_MINUTES_AFTER: 120,
    /** Held connections and through-running built from the PID GTFS, hashed by trip id into `<bucket>.json` files of the Prague data. */
    CONNECTION_BUCKETS_DIR: 'connection_buckets',
    /** Must match departs-data's `CONNECTION_BUCKET_COUNT`. */
    CONNECTION_BUCKET_COUNT: 256,
    /** Parsed buckets kept per isolate; each is a few KB, so all of them fit. */
    CONNECTION_BUCKETS_CACHED: 256,
    /** How far a board row's time may lie from Golemio's scheduled time and still be that departure's: a trip id runs on several days. */
    BOARD_ROW_MATCH_MS: 60 * 60 * 1000,
    /** `departure_buckets/` files one board request may read for its connections, well under the Worker's 50 subrequests. */
    BOARD_BUCKETS_PER_REQUEST: 8,
    /** Trips whose GTFS stop ids are kept in memory for the vehicle detail. */
    TRIP_STOP_IDS_CACHED: 256,
    /** How long a trip whose stop ids couldn't be read waits before the next try. */
    TRIP_STOP_IDS_RETRY_MS: 5 * 60 * 1000,
    /** How long mapped planned exclusions stay at the edge: rebuilt after `CACHE_TTL.RSS_EXCLUSIONS`, served past it while the feed is down. */
    EXCLUSIONS_STORE_S: 6 * 3600,
    FEEDS: {
        exclusions: 'https://pid.cz/feed/rss-vyluky/',
    }
} as const;
