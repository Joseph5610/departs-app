/**
 * Configuration for Prešov (DPMP): GTFS static data plus a realtime CSV export.
 */
export const DPMP_CONFIG = {
    /** The CSV is served as raw bytes in the Windows Central European code page. */
    CSV_ENCODING: 'windows-1250',
    CSV_DELIMITER: ';',
    /** Edge cache hint for the CSV; upstream refreshes it roughly every 15s. */
    CSV_CACHE_TTL_S: 10,

    /**
     * How long a vehicle missing from the CSV keeps its last report. The export routinely drops
     * vehicles for one to six 15s snapshots; without this the map and detail flicker to fallback.
     */
    DROPOUT_GRACE_MS: 120_000,

    /** CSV `DIRECTION` to GTFS `direction_id`. D/Z/R (depot and positioning runs) have no GTFS trip. */
    DIRECTION_IDS: new Map<string, number>([['T', 0], ['P', 1]]),

    /**
     * Plausible `VARIATION` range in seconds (positive is ahead). Night runs past midnight sometimes
     * report hours of deviation (e.g. +20851 s); outside this range the delay is unknown.
     */
    MAX_AHEAD_S: 900,
    MAX_LATE_S: 7200,

    /** Route type assumed for vehicles whose line is missing from routes.json. */
    FALLBACK_ROUTE_TYPE: 'bus',

    /** Minimum movement before a new bearing is derived from consecutive positions. */
    BEARING_MIN_MOVE_M: 15,
    BEARING_CACHE_MAX_ENTRIES: 512,
} as const;
