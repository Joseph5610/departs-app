import type { RouteType } from '@/types';
import { DAY_MS, HOUR_MS, MINUTE_MS } from '@shared/time';

/** Display order of transport modes wherever they are listed or sorted. */
export const ROUTE_TYPE_ORDER: RouteType[] = ['metro', 'train', 'tram', 'trolleybus', 'bus', 'ferry', 'funicular'];

/*
 * Delay definitions. Each screen deliberately uses its own window for "on time":
 * the map tiers, the stats distribution and the vehicle badges. Keep them here, side by side.
 */

/**
 * Map colouring and filtering bands, each up to `maxDelayS` inclusive. Vehicles without delay data
 * count as on time.
 */
export const DELAY_TIERS = [
    { key: 'aheadOfTime', maxDelayS: -60, color: '#38bdf8', includesUnknown: false },
    { key: 'onTime', maxDelayS: 120, color: '#4ade80', includesUnknown: true },
    { key: 'moderate', maxDelayS: 300, color: '#fbbf24', includesUnknown: false },
    { key: 'high', maxDelayS: 600, color: '#f87171', includesUnknown: false },
    { key: 'severe', maxDelayS: Infinity, color: '#6b21a8', includesUnknown: false },
] as const;


/** Thresholds for the city stats the app computes from the vehicle list. */
export const STATS_AGGREGATION = {
    /** Delays beyond this in either direction are treated as ghost vehicles and ignored. */
    MAX_PLAUSIBLE_DELAY_S: 7200,
    ON_TIME_MAX_DELAY_S: 60,
    DELAYED_THRESHOLD_S: 300,
    MOST_DELAYED_LIMIT: 20,
    /** Most-delayed rows shown before the card offers to expand. */
    MOST_DELAYED_PREVIEW: 5,
    BUSIEST_LINES_LIMIT: 5,
    /** Placeholder for a missing vehicle or trip ID in most_delayed entries. */
    MISSING_ID: 'N/A',
};

/** Vehicle badges and stop times read as late or early only beyond this many seconds. */
export const DELAY_BADGE_TOLERANCE_S = 30;

/** A transfer counts as held only once the onward trip waits this long; live delays are not precise enough below a minute. */
export const TRANSFER_HOLD_MIN_S = 60;

export const POS_OPENING = {
    /** Within this many minutes of closing, the panel warns that the point of sale closes soon. */
    CLOSING_SOON_MIN: 30,
};

/** Walking to a stop and catching a departure. */
export const WALKING = {
    /** Average urban walking speed in m/s (3.6 km/h). */
    SPEED_MPS: 1.0,
    /** Closer than this, the user is at the stop. */
    AT_STOP_M: 40,
    /** A coarse location fix widens the at-stop radius to its accuracy, but never past this. */
    AT_STOP_MAX_M: 60,
    /** Beyond this (about 12 minutes), the distance is shown without a walking time and My trip offers no walk reminder. */
    MAX_REASONABLE_M: 750,
    /** Extra seconds for finding the platform and validating a ticket. */
    CATCH_BUFFER_S: 120,
};

/** The app's own delay estimate from the hourly timetable slice, for networks whose feed reports none (`estimatesDelay`). */
export const DELAY_ESTIMATE_CONFIG = {
    /** A slice that failed to load (not yet published, CDN hiccup) is asked for again this often. */
    SLICE_RETRY_MS: 60_000,
    /** A larger estimate means the vehicle is on another trip or parked, not that late. */
    MAX_DELAY_S: 90 * 60,
    /** A vehicle at its last stop this long after the scheduled arrival has finished its trip and shows no delay. */
    FINISHED_GRACE_S: 5 * 60,
    /** Within this distance of its last stop a vehicle counts as there, whatever state the feed reports (turning loops and sidings included). */
    AT_LAST_STOP_M: 1500,
    /** A vehicle reporting a stop off its trip is placed on a leg only if it strays from the straight leg by at most this share of its length, or this many metres. */
    LEG_DETOUR_SHARE: 0.25,
    LEG_DETOUR_MIN_M: 500,
    /** The network never reports a vehicle as early (it waits at its stop), so neither does the estimate. */
    CLAMP_EARLY: true,
};

/** Estimating how far along its shape a vehicle is, for networks that publish no shape distances. */
export const ROUTE_PROGRESS_CONFIG = {
    /** A stop served twice snaps to its first pass when that is within this many metres of the closest one. */
    STOP_SNAP_TOLERANCE_M: 25,
    /** Stops either side of the reported one that bound where the vehicle is searched for on the shape. */
    STOP_WINDOW: 1,
    /** A vehicle further than this from its shape is off route, so none of the line is marked travelled. */
    MAX_OFFSET_M: 300,
};

/** A trip whose last stop is this far in the past is shown as ended. */
export const TRIP_CONFIG = {
    /** Line badges a collapsed transfers row shows before a "+n". */
    TRANSFER_PREVIEW_LINES: 5,
    ENDED_GRACE_S: 120,
    /** The same while the live vehicle still has stops before the last leg: feeds understate delays, but also leave parked vehicles on old trips. */
    EN_ROUTE_ENDED_GRACE_S: 30 * 60,
    /** How often views re-check whether a trip has ended. */
    ENDED_CHECK_MS: 15_000,
};

/** "I'm on this vehicle" mode. */
export const RIDE_CONFIG = {
    /** A stored ride older than this is dropped instead of resumed. */
    MAX_AGE_MS: 4 * HOUR_MS,
    /** How long the arrival stays shown before the ride ends itself. */
    ARRIVED_CLEAR_MS: 20_000,
    /**
     * A ride whose vehicle reached the exit longer ago than this is dropped instead of shown as arrived, e.g. on
     * reopening the app after getting off; the rider was already notified.
     */
    ARRIVED_STALE_MS: 2 * MINUTE_MS,
    /** The same for a ride only the clock ended (no live position), counted from the trip's end, which needs a grace period first. */
    ARRIVED_BY_CLOCK_STALE_MS: 10 * MINUTE_MS,
    /** How long a stack of bars opened by hovering waits before folding once the mouse left it. */
    STACK_FOLD_DELAY_MS: 300,
    /** Vibration when the next stop is the rider's (Android; iOS ignores it). */
    VIBRATE_PATTERN: [200, 100, 200],
};

/** Prague metro trains: five cars, numbered from the front as PID's `vehicle_couplings` does. */
export const METRO_TRAIN_CARS = 5;

/** My trip: a trip the user takes, from a stop (with an alert before it leaves) and/or to an exit (with an alert before it). */
export const MY_TRIP_CONFIG = {
    /** Trips the user can have active at once, e.g. a tram and the metro they change to. */
    MAX_TRIPS: 3,
    /** Minutes before the departure the user can pick, besides their walk to the stop. */
    LEAD_MINUTES: [2, 5, 10, 15] as const,
    /** The lead preselected when the user's walk to the stop is unknown. */
    DEFAULT_LEAD_MIN: 5,
    /** A trip counts as under way (e.g. for where the map opens) from this long before its departure from the user's stop. */
    UNDERWAY_BEFORE_MS: 10 * MINUTE_MS,
    /** A withdrawal the server never confirmed is sent again until this old; by then the server has dropped the trip itself. */
    WITHDRAWAL_KEEP_MS: DAY_MS,
    /** How often the trip re-checks which reminder leads still fit before the departure. */
    CLOCK_MS: 30_000,
};

export const DEPARTURES_CONFIG = {
    /** Two networks' departures of one mode this close in scheduled time may be one trip (`withNetworkDepartures`). */
    SAME_TRIP_WINDOW_MS: 60_000,
    /** Headsign words this long or longer tell two networks' spellings of one place apart from abbreviations (`St. Město u U.H.`). */
    SAME_TRIP_WORD_CHARS: 4,
    /** How often an empty metro board re-checks the metro's closed hours. */
    METRO_CLOSED_CHECK_MS: 60_000,
    /** Lines a station board's platform section lists before its "more lines" button. */
    SECTION_PREVIEW_LINES: 3,
    /** Only departures expected within this window count towards the board's delay statistics. */
    DELAY_STATS_WINDOW_MS: 30 * MINUTE_MS,
    /** Home sheet countdowns read in minutes below this; later departures show their clock time instead. */
    COUNTDOWN_MINUTES_LIMIT: 60,
    /** Departures stay listed this long after their expected time, while the vehicle may still be at the stop. */
    PAST_GRACE_MS: MINUTE_MS,
    /** Net delay change across the board, in seconds, beyond which the trend reads as worsening or improving. */
    TREND_THRESHOLD_S: 30,
    /** How long a delay change stays visible next to a departure after an update. */
    DELAY_DELTA_VISIBLE_MS: 5000,
    /** How long a fresh delay change replaces a departure's countdown before it rolls back. */
    DELAY_DELTA_FLASH_MS: 1400,
    /** A previous fetch older than this many refresh intervals is not compared against for delay changes. */
    DELAY_DELTA_MAX_AGE_REFRESHES: 2,
    /** Next departures listed in a shared stop's message. */
    SHARE_SUMMARY_COUNT: 3,
    /** Upcoming departures of a pinned line on the home sheet: the next one and the one after. */
    FAVORITE_CARD_COUNT: 2,
    /** Departures a favourite's home card lists, always this many where there are, so the carousel's cards match. */
    HOME_CARD_ROWS: 2,
    /** Directions a nearby stop's home card lists one line each, and the departures named on each line. */
    NEARBY_CARD_DIRECTIONS: 3,
    NEARBY_CARD_PER_DIRECTION: 2,
    /** Pinned lines and stops the home sheet lists; its Favourites heading opens all of them. */
    HOME_FAVORITES_LIMIT: 5,
    /** Departures shown per direction before the board offers to expand it. */
    VISIBLE_PER_GROUP: 3,
    /** Favourites and nearby cards fetch only this many departures per line and direction: the rows they show, plus one just leaving. */
    FAVORITES_PER_LINE: 4,
    /** How often the home sheet's departures refresh while it sits at its peek, where none of them show. */
    PEEK_REFRESH_MS: 2 * MINUTE_MS,
};
