/** Floor plans of stations (`indoor/` on the static data CDN, from OpenStreetMap). */
export const INDOOR_MAP = {
    /** Floor plans and the floor switcher appear from this zoom. */
    MIN_ZOOM: 16,
    /** Street level: a station's plan opens there, or on the floor nearest it. */
    DEFAULT_LEVEL: 0,
    /** Another station's plan replaces the shown one once its centre is this many times nearer the middle of the map. */
    SWITCH_RATIO: 2,
    /** The station and platform indexes are read again this often. */
    INDEX_REFRESH_MS: 5 * 60_000,
};

/** When the map asks for data for its view. */
export const MAP_DATA = {
    BOUNDS_DEBOUNCE_MS: 800,
    MIN_ZOOM: 9,
    /** How often stop badges check whether night lines are due. */
    NIGHT_LINES_CHECK_MS: 5 * 60_000,
};

/**
 * Snaps the vehicles request to XYZ map tiles so nearby viewports share edge-cached responses.
 * Tiles are taken at `floor(zoom) - TILE_ZOOM_OFFSET`: a larger offset means a coarser grid,
 * more cache sharing and more vehicles fetched beyond the screen edge.
 */
export const VEHICLE_BOUNDS_GRID = {
    ENABLED: true,
    TILE_ZOOM_OFFSET: 0,
};

export const MAP_CAMERA = {
    /** Whole-city view, used when opening or switching a city. */
    CITY_OVERVIEW_ZOOM: 12,
    /** Opening view when restoring the user's last known location. */
    USER_LOCATION_ZOOM: 16,
    STOP_SELECT_ZOOM: 16,
    VEHICLE_SELECT_ZOOM: 15,
    /** A selected stop is never shown below this zoom. */
    MIN_STOP_ZOOM: 14,
    ANIMATION_MS: 1500,
    FLY_MS: 2000,
    EASE_MS: 1000,
    STOP_ZOOM_IN_MS: 500,
};

/** The map shows no vehicles, and polls no other network, over a view wider than this (about all of Czechia). */
export const FLEET_VIEW = {
    MAX_SPAN_DEG: 5,
    /** A neighbouring network with no vehicle within `NEAR_MARGIN_DEG` of the view is polled only this often. */
    AWAY_REFRESH_MS: 30_000,
    /** About 3 km, further than a train gets in `AWAY_REFRESH_MS`. */
    NEAR_MARGIN_DEG: 0.04,
};

/** A timeline stop without departures opens the board of a stop of its name within this distance (`boardableStopId`). */
export const BOARDABLE_STOP_RADIUS_M = 250;

export const SHARED_GROUND = {
    /** The selected network stays selected while it has at least this share of the busiest network's stops in view. */
    KEEP_SELECTED_SHARE: 0.05,
    /** When another network's vehicle of the same line is one of the selected network's, so only one is drawn (`isSameVehicle`). */
    TWIN_VEHICLE: { nearM: 300, radiusM: 2_000, maxDelayGapS: 180, maxBearingGapDeg: 90 },
} as const;

export const VEHICLE_ANIMATION = {
    /** How long a vehicle slides from its previous to its new position. */
    DURATION_MS: 1000,
    /** Squared degree distance (~1.5 km) beyond which a vehicle snaps instead of sliding. */
    MAX_SLIDE_DISTANCE_SQ: 0.0002,
    /** How long an off-screen vehicle's last shown position and time are remembered; must exceed QUERY_TIMING_MS.LIVE_GC. */
    ABSENT_MEMORY_MS: 2 * 60 * 1000,
    /** Above this many vehicles shown they jump instead of sliding: a slide re-sends every vehicle to the map each frame. */
    MAX_SLIDING_VEHICLES: 1000,
};

/** The pulsing ring around the selected vehicle on the map. */
export const SELECTED_VEHICLE_PULSE = {
    SPEED_DIVISOR: 350,
    BASE_RADIUS: 28,
    RADIUS_AMPLITUDE: 20,
    BASE_OPACITY: 0.85,
    OPACITY_DIVISOR: 65,
    /** The ring pulses this long after the vehicle is picked or moves, then rests: a pulse repaints the whole map every frame. */
    PULSE_MS: 3000,
    /** ...and then fades out over this long, leaving no ring. */
    FADE_MS: 600,
};

/** How the map opens and when it finds the user again. */
export const LAUNCH_VIEW = {
    /** A saved position or map view older than this is not reopened; the city overview is shown instead. */
    SAVED_MAX_AGE_MS: 12 * 60 * 60 * 1000,
    /** Back from the background after this long, the map moves to a fresh position again. */
    RESUME_RELOCATE_AFTER_MS: 15 * 60 * 1000,
    /** How long a launch fix waits for every city's coverage before the map moves by what has loaded. */
    COVERAGE_WAIT_MS: 3000,
    /** Zoom onto a launch fix by its accuracy, finest first; the last step catches the rest. */
    ZOOM_BY_ACCURACY: [
        { maxAccuracyM: 200, zoom: 15 },
        { maxAccuracyM: 1500, zoom: 14 },
        { maxAccuracyM: Infinity, zoom: 13 },
    ],
} as const;

/** The basemap's river names, the one text layer the light style keeps below its roads. */
export const WATERWAY_LABEL_LAYER = 'waterway_label';
