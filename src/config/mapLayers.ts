import type {
    BackgroundLayerSpecification,
    CircleLayerSpecification,
    HeatmapLayerSpecification,
    FillLayerSpecification,
    SymbolLayerSpecification,
    LineLayerSpecification,
    ExpressionSpecification,
    FilterSpecification
} from 'maplibre-gl';
import type { RouteType } from '@/types';
import { MAP_CAMERA } from './map';
import { DELAY_TIERS } from './transit';
import { FALLBACK_ROUTE_COLOR } from './ui';
import { mixHex } from '@/lib/color';

/** A feature's line colour; a vehicle reaches the map uncoloured until its city's routes.json loads, or for a line it lacks. */
const ROUTE_COLOR: ExpressionSpecification = ['to-color', ['get', 'route_color'], FALLBACK_ROUTE_COLOR];

/** GeoJSON source IDs, shared by the layers below, the <Source> elements and direct map updates. */
export const MAP_SOURCES = {
    STOPS: 'city-stops',
    STATIONS: 'stop-stations',
    VEHICLES: 'city-vehicles',
    SELECTED_VEHICLE: 'selected-vehicle',
    ROUTE_SHAPE: 'route-shape',
    NETWORK_LINES: 'network-lines',
    USER_LOCATION: 'user-location',
    POINTS_OF_SALE: 'points-of-sale-source',
    ALERTS: 'alerts-source',
    INDOOR: 'indoor-source',
    PLATFORMS: 'platforms-source',
} as const;

/** The app's UI face at the text's roundness (index.css), for codes drawn on map canvases as the UI draws them. */
export const MAP_CANVAS_FONT = '"Allo Canvas", Arial, sans-serif';

/** Canvas-drawn images registered by lib/map/icons.ts. */
export const MAP_ICONS = {
    VEHICLE_ARROW: 'v-arrow-centered',
    /** Prefix of the stop badge images (`stop-badge:<city>:<star>:<platform code>:<badges>`), drawn on demand by lib/map/stopBadges.ts. */
    STOP_BADGE_PREFIX: 'stop-badge:',
    POS_MACHINE: 'pos-machine-icon',
    POS_INFO: 'pos-info-icon',
    POS_OFFICE: 'pos-office-icon',
    INDOOR_ELEVATOR: 'indoor-elevator-icon',
    INDOOR_TOILETS: 'indoor-toilets-icon',
    INDOOR_TICKETS: 'indoor-tickets-icon',
    /** Prefix of the alert marker images (`alert-marker:<icon kind>:<tone>`), drawn by lib/map/alertMarkers.ts. */
    ALERT_MARKER_PREFIX: 'alert-marker:',
} as const;

export const MAP_LAYERS = {
    STOP_HEAT: 'stop-heat',
    STOP_LIGHTS: 'stop-lights',
    STATION_BADGES: 'station-badges',
    STATION_NAMES: 'station-names',
    PLATFORM_BADGES: 'platform-badges',
    STOP_ENTRANCES: 'entrance-layer',
    VEHICLE_POINTS: 'vehicles-point',
    VEHICLE_DOTS: 'vehicles-dot',
    VEHICLE_DIRECTIONS: 'vehicles-direction',
    VEHICLE_LABELS: 'vehicles-label',
    SELECTED_VEHICLE_PULSE: 'vehicle-selected-pulse',
    SELECTED_VEHICLE_POINT: 'vehicle-selected-point',
    SELECTED_VEHICLE_DIRECTION: 'vehicle-selected-direction',
    SELECTED_VEHICLE_LABEL: 'vehicle-selected-label',
    NETWORK_LINE_CASING: 'network-line-casing',
    NETWORK_LINE: 'network-line',
    ROUTE_LINE_CASING: 'route-line-casing',
    ROUTE_LINE: 'route-line',
    ROUTE_STOPS: 'route-stops',
    ROUTE_TERMINALS: 'route-terminals',
    USER_LOCATION_PULSE: 'user-location-pulse',
    USER_LOCATION_POINT: 'user-location-point',
    POINTS_OF_SALE: 'pos-point',
    ALERTS: 'alerts-point',
    PLATFORMS_AREA: 'platforms-area',
    PLATFORMS_LINE: 'platforms-line',
    INDOOR_DIM: 'indoor-dim',
    INDOOR_FLOOR: 'indoor-floor',
    INDOOR_PLATFORM: 'indoor-platform',
    INDOOR_PLATFORM_LINE: 'indoor-platform-line',
    INDOOR_UNIT: 'indoor-unit',
    INDOOR_WALL: 'indoor-wall',
    INDOOR_FOOTWAY: 'indoor-footway',
    INDOOR_STAIRS: 'indoor-stairs',
    INDOOR_ELEVATOR: 'indoor-elevator',
    INDOOR_POINT: 'indoor-point',
    INDOOR_LABEL: 'indoor-label',
} as const;

/** Places in the drawing order, bottom first (`LayerSlots`): a layer names one as its `beforeId` to stay under the lines, vehicles and stops. */
export const MAP_LAYER_SLOTS = {
    GROUND: 'slot-ground',
    POINTS_OF_SALE: 'slot-points-of-sale',
} as const;

/** Layers whose click opens a stop's departures. */
export const STOP_CLICK_LAYERS: string[] = [MAP_LAYERS.STATION_BADGES, MAP_LAYERS.STATION_NAMES, MAP_LAYERS.PLATFORM_BADGES];
/** Layers whose click opens a vehicle's detail. */
export const VEHICLE_CLICK_LAYERS: string[] = [MAP_LAYERS.VEHICLE_POINTS, MAP_LAYERS.VEHICLE_DOTS, MAP_LAYERS.VEHICLE_DIRECTIONS, MAP_LAYERS.VEHICLE_LABELS];
export const INTERACTIVE_LAYER_IDS: string[] = [...STOP_CLICK_LAYERS, MAP_LAYERS.STOP_LIGHTS, ...VEHICLE_CLICK_LAYERS, MAP_LAYERS.POINTS_OF_SALE, MAP_LAYERS.ALERTS];

/** Stop badges: one rounded tile per mode serving the stop, in each mode's colour. */
export const STOP_BADGE = {
    /** Tile edge in CSS pixels at icon-size 1; a station's tiles join into one pill. */
    TILE_PX: 24,
    /** Line between joined tiles, so two same-coloured modes still read as two. */
    DIVIDER_PX: 1,
    DIVIDER_COLOR: 'rgba(0, 0, 0, 0.35)',
    /** A favourite's star on the pill's top-right corner, as fractions of the tile edge. */
    STAR_RADIUS_SCALE: 0.36,
    STAR_MARGIN_SCALE: 0.4,
    STAR_COLOR: '#f59e0b',
    STAR_OUTLINE: '#111111',
    /** A platform's code: a white circle beside its pill, sized and spaced as fractions of the tile edge. */
    CODE_FILL: '#f8fafc',
    CODE_INK: '#0f172a',
    CODE_GAP_SCALE: 0.12,
    /** Lettering of metro lines and platform codes, sized by character count as fractions of the shape. */
    FONT: MAP_CANVAS_FONT,
    LETTER_SCALES: [0.62, 0.5, 0.4],
    /** A circle's share of its square's room for lettering, so a code keeps a margin round it. */
    CIRCLE_LETTER_INSET: 0.82,
    PIXEL_RATIO: 2,
    /** Corner radius and glyph size as fractions of the tile edge. */
    RADIUS_SCALE: 0.22,
    GLYPH_SCALE: 0.66,
    /** Glyph stroke in its 24-unit viewBox; Lucide's own is 2. */
    GLYPH_STROKE: 2.2,
    /** The star's inner points and outline, as fractions of its radius. */
    STAR_INNER_SCALE: 0.48,
    STAR_STROKE_SCALE: 0.35,
    MODE_COLORS: {
        metro: '#E8710A',
        train: '#1F3F8F',
        tram: '#C8102E',
        trolleybus: '#13856B',
        bus: '#1C7CC0',
        ferry: '#6B3FA0',
        funicular: '#8A5A2B',
        unknown: '#64748B',
    } satisfies Record<RouteType, string>,
} as const;

/** Alert markers: a diamond road sign with the alert's icon, as the alerts list draws it; no vehicle or stop is drawn as one. */
export const ALERT_MARKER = {
    /** Diamond width and height in CSS pixels at icon-size 1. */
    SIZE_PX: 34,
    PIXEL_RATIO: 2,
    /** White border and its thin dark rim, as fractions of the size, so the sign reads on both basemaps. */
    RING_SCALE: 0.07,
    RIM_SCALE: 0.025,
    RIM_COLOR: 'rgba(0, 0, 0, 0.5)',
    /** The leg the sign stands on, so the sign clears the stop badge drawn over its foot. */
    LEG_PX: 15,
    LEG_WIDTH_PX: 2.5,
    /** Corner rounding as a fraction of the diamond's side. */
    RADIUS_SCALE: 0.16,
    GLYPH_SCALE: 0.4,
    GLYPH_STROKE: 2.4,
    TONES: {
        normal: { fill: '#f59e0b', ink: '#1c1917' },
        high: { fill: '#dc2626', ink: '#ffffff' },
    },
    LABEL: {
        dark: { text: '#fbbf24', halo: '#0f172a' },
        light: { text: '#b45309', halo: '#ffffff' },
    },
} as const;

const MAP_FONT_STACK = ['Allo SemiBold', 'Arial Unicode MS Regular'];

/** Our labels' glyphs, served from `public/` so the basemap provider cannot change how they render; `ranges` lists the files there. */
export const MAP_GLYPHS = {
    fontStack: MAP_FONT_STACK.join(','),
    /** Served immutable for a year (`public/_headers`) and kept by the service worker: changed glyphs need a new folder name. */
    path: '/fonts/allo-crisp',
    ranges: [0, 256, 512, 768, 1024, 1280, 7424, 7680, 8192, 8448, 8704, 9216, 9472, 9984, 11264, 42752, 43776, 64256],
} as const;
const IS_ENTRANCE: ExpressionSpecification = ['==', ['get', 'kind'], 'entrance'];
const MAP_TOKENS = {
    zoom: {
        vehicles: { min: 10, max: 15 },
        /** Zoomed out, the fleet shrinks to plain dots from `dots`; line numbers and arrows fade in over `labels`. */
        vehicleDots: { dots: 7, labels: { from: 10.5, to: 11 } },
        /** Over these zooms each station's glow shrinks and fades into its growing badge; whole zooms, as data-driven paint is sampled at them. */
        glowToBadge: { from: 12, to: 13 },
        /** Stations are drawn as mode badges from here. */
        badges: 13,
        /** Station names show from here; a whole zoom, since layout steps are read at the tile's zoom. */
        labels: 14,
        /** From here a station's platforms take over from its badge. */
        platforms: 16,
    },
    colors: {
        stroke: '#000000',
        /** A vehicle dot's rim: a step off black, so it stays soft on light dots yet rims the darkest line colours. */
        vehicleRim: '#18181b',
        routeDefault: '#ffffff',
        vehicleLabelText: '#f8fafc',
    },
    /** How much stations and platforms grow from the platforms' zoom to zoom 18. */
    platformGrowth: 1.25,
    route: {
        /** How far a travelled segment's colour is blended toward `traversedTarget`; drawn opaque so streets and casing do not muddy it. */
        traversedMix: { dark: 0.5, light: 0.6 },
        /** Travelled segments are drawn at this fraction of the route line's width. */
        traversedWidthScale: 0.85,
        traversedCasingOpacity: 0.5,
        /** Dark theme washes out toward mid grey, since fading toward its background would make dark feed colours vanish. */
        traversedTarget: { dark: '#52525b', light: '#f4f4f5' },
    },
    network: {
        zoom: { min: 10, max: 16 },
        /** Metro lines are drawn bold, each in its colour; merged tram and trolleybus tracks thinner. */
        metroWidth: { min: 2.5, max: 7 },
        width: { min: 1.5, max: 4.5 },
        /** Extra width of the casing over its line. */
        casingExtra: 1.5,
        /** Widths grow late, so the network stays thin until the streets around it are drawn. */
        zoomCurve: 1.6,
        /** While a trip's route is drawn, lines blend this far toward the basemap's ground; opaque, so overlapping pieces do not stack darker. */
        dimmedMix: { dark: 0.55, light: 0.6 },
        dimTarget: { dark: '#0e0e0e', light: '#fafaf8' },
    },
};

/** The zoom from which platforms are drawn instead of their station's badge. */
export const PLATFORMS_MIN_ZOOM = MAP_TOKENS.zoom.platforms;
/** Below this zoom the fleet is plain dots without line numbers. */
export const VEHICLE_LABELS_MIN_ZOOM = MAP_TOKENS.zoom.vehicleDots.labels.from;

/**
 * Below the badges' zoom, stations are a soft density haze per network with each station a faint point of light
 * over it; both fade out over `glowToBadge` as the badges grow out of the lights.
 */
export const STOP_HEAT = {
    /** Below this zoom the networks are a few pixels wide and nothing is drawn: a heatmap pass per network stalls the map at world scale. */
    fromZoom: 5,
    radius: { 5: 4, 8: 9, 11: 22, 13: 28 },
    intensity: { 5: 0.04, 8: 0.12, 11: 0.5, 13: 0.6 },
    /** Haze opacity by zoom: fading in from `fromZoom`, full when zoomed out, receding as stations spread apart, gone at the badges. */
    opacity: { 5: 0, 6: 0.9, 10: 0.9, 12: 0.35 },
    /** Haze colour by density: alpha of the network's muted colour, then of its own, then of it lightened by `brighten`. */
    ramp: { sparse: [0.08, 0.18], mid: [0.3, 0.5], dense: [0.6, 0.75], peak: 0.95, brighten: 0.25 },
    lights: { radius: { 5: 0.6, 8: 1.1, 11: 2.2, 12: 3, 13: 4 }, blur: 0.3, opacity: { 5: 0.45, 10: 0.6, 12: 0.7 }, brighten: 0.2 },
    /** Below this zoom a tapped light zooms in by `zoomInBy` toward it instead of opening its station. */
    tapToOpenFrom: 11,
    zoomInBy: 2,
    /** Badge scale when it starts to grow out of its light, and the zoom past the morph's start by which it is opaque. */
    badgeMorph: { scale: 0.35, opaqueAfter: 0.8 },
    /** Mode colours blend this far toward the map's ground, so stops recede behind the vehicles drawn in the same colours. */
    muted: { mix: { dark: 0.5, light: 0.45 }, target: { dark: '#0e0e0e', light: '#fafaf8' } },
} as const;


// -----------------------------------------------------------------------------
// STOPS & STATIONS
// -----------------------------------------------------------------------------

/** The halo map labels sit on, so they read on each basemap. */
export const MAP_LABEL_HALO = { dark: '#111111', light: '#ffffff' } as const;
/** Stop label text in each theme. */
export const MAP_LABEL_TEXT = { dark: '#bdbdbd', light: '#111111' } as const;
/** Point-of-sale labels: quieter than stop names, so the network stays the map's subject. */
export const POS_LABEL_COLORS = {
    dark: { text: '#94a3b8', halo: '#0f172a' },
    light: { text: '#64748b', halo: '#ffffff' },
} as const;

const STATION_NAME_TEXT = {
    'text-font': MAP_FONT_STACK,
    'text-letter-spacing': 0.05,
    'text-max-width': 8,
    'text-justify': 'center',
} as const;
/** One size curve for a station's name, drawn by the badge layer below `zoom.platforms` and the name layer above it. */
const STATION_NAME_SIZE: ExpressionSpecification =
    ['interpolate', ['linear'], ['zoom'], MAP_TOKENS.zoom.labels, 11, MAP_TOKENS.zoom.platforms, 13, 18, 15];
/** A soft halo, still wide enough to read a name lying on the vehicles waiting at its station. */
const STATION_NAME_PAINT = {
    'text-color': MAP_LABEL_TEXT.dark,
    'text-halo-color': MAP_LABEL_HALO.dark,
    'text-halo-width': 1.5,
    'text-halo-blur': 0.5,
} as const;
/** Badge scale across the zoom range in which stations are drawn whole. */
const badgeSize = (atLow: number, atHigh: number): ExpressionSpecification =>
    ['interpolate', ['linear'], ['zoom'], MAP_TOKENS.zoom.glowToBadge.from, atLow * STOP_HEAT.badgeMorph.scale, MAP_TOKENS.zoom.badges, atLow, MAP_TOKENS.zoom.platforms, atHigh, 18, atHigh * MAP_TOKENS.platformGrowth];

const byZoom = (curve: 'linear' | number, stops: Readonly<Record<number, number>>): ExpressionSpecification =>
    ['interpolate', curve === 'linear' ? ['linear'] : ['exponential', curve], ['zoom'], ...Object.entries(stops).flatMap(([zoom, value]) => [Number(zoom), value])];

/** One network's station haze; `MapLayers` draws one per network, filtered to its stations and in its colour. */
export const stopHeat: HeatmapLayerSpecification = {
    id: MAP_LAYERS.STOP_HEAT,
    type: 'heatmap',
    source: MAP_SOURCES.STATIONS,
    minzoom: STOP_HEAT.fromZoom,
    maxzoom: MAP_TOKENS.zoom.glowToBadge.to,
    paint: {
        'heatmap-radius': byZoom(1.5, STOP_HEAT.radius),
        'heatmap-intensity': byZoom(2, STOP_HEAT.intensity),
        'heatmap-opacity': ['interpolate', ['linear'], ['zoom'],
            ...Object.entries(STOP_HEAT.opacity).flatMap(([zoom, value]) => [Number(zoom), value]),
            MAP_TOKENS.zoom.glowToBadge.to, 0],
    },
};

export const stopLights: CircleLayerSpecification = {
    id: MAP_LAYERS.STOP_LIGHTS,
    type: 'circle',
    source: MAP_SOURCES.STATIONS,
    minzoom: STOP_HEAT.fromZoom,
    maxzoom: MAP_TOKENS.zoom.glowToBadge.to,
    paint: {
        'circle-radius': byZoom(1.5, STOP_HEAT.lights.radius),
        'circle-blur': STOP_HEAT.lights.blur,
        'circle-opacity': ['interpolate', ['linear'], ['zoom'],
            ...Object.entries(STOP_HEAT.lights.opacity).flatMap(([zoom, value]) => [Number(zoom), value]),
            MAP_TOKENS.zoom.glowToBadge.to, 0],
    },
};

/**
 * A station as one badge of its modes, with its name above or below it from `zoom.labels`. Badges that
 * collide give way by mode rank; a name that fits neither above nor below is dropped, never laid over a badge.
 */
export const stationBadges: SymbolLayerSpecification = {
    id: MAP_LAYERS.STATION_BADGES,
    type: 'symbol',
    source: MAP_SOURCES.STATIONS,
    minzoom: MAP_TOKENS.zoom.glowToBadge.from,
    // Hands over to its platforms at one zoom, with no crossfade in which both are too faint to read.
    maxzoom: MAP_TOKENS.zoom.platforms,
    layout: {
        ...STATION_NAME_TEXT,
        'icon-size': badgeSize(0.6, 0.9),
        'icon-padding': 2,
        'text-field': ['step', ['zoom'], '', MAP_TOKENS.zoom.labels, ['get', 'stop_name']],
        'text-size': STATION_NAME_SIZE,
        // Only below or above: the offset counts from the point, and a badge of several tiles is wider than any side offset.
        'text-variable-anchor': ['top', 'bottom'],
        // Close under or over the badge, as its caption.
        'text-radial-offset': 1.3,
        'text-padding': 4,
        'text-optional': true,
        'symbol-sort-key': ['coalesce', ['get', 'mode_rank'], 99],
    },
    paint: {
        ...STATION_NAME_PAINT,
        'icon-opacity': ['interpolate', ['linear'], ['zoom'],
            MAP_TOKENS.zoom.glowToBadge.from, 0, MAP_TOKENS.zoom.glowToBadge.from + STOP_HEAT.badgeMorph.opaqueAfter, 1],
    }
};

/**
 * A station's name once its platforms carry the badges: on its point when that is free, else beside it,
 * set as the badge layer set it below this zoom.
 */
export const stationNames: SymbolLayerSpecification = {
    id: MAP_LAYERS.STATION_NAMES,
    type: 'symbol',
    source: MAP_SOURCES.STATIONS,
    minzoom: MAP_TOKENS.zoom.platforms,
    layout: {
        ...STATION_NAME_TEXT,
        'text-field': ['get', 'stop_name'],
        'text-size': STATION_NAME_SIZE,
        // Clear of the platform pills that usually sit on the station's point: above or below them first.
        'text-variable-anchor': ['top', 'bottom', 'left', 'right', 'top-left', 'top-right', 'bottom-left', 'bottom-right'],
        // Past the pills packed round the point when the platforms first show; nearer, every side is taken.
        'text-radial-offset': 3,
        // Keeps neighbouring names apart among the platform pills, so a dense centre is not a wall of text.
        'text-padding': 15,
        'symbol-sort-key': ['coalesce', ['get', 'mode_rank'], 99],
    },
    paint: STATION_NAME_PAINT,
};

/** Each platform as a pill of its modes (a metro platform: its line) with its code in a circle beside it. */
export const platformBadges: SymbolLayerSpecification = {
    id: MAP_LAYERS.PLATFORM_BADGES,
    type: 'symbol',
    source: MAP_SOURCES.STOPS,
    minzoom: MAP_TOKENS.zoom.platforms,
    filter: ['!', IS_ENTRANCE],
    layout: {
        // Takes over from its station's badge at the same scale, and grows from there.
        'icon-size': badgeSize(0.6, 0.9),
        'icon-allow-overlap': true,
        'symbol-sort-key': ['coalesce', ['get', 'mode_rank'], 99],
    },
};

/** The map's small grey labels of places inside stations (entrances, rooms on floor plans). */
const PLACE_LABEL = {
    layout: {
        'text-font': MAP_FONT_STACK,
        'text-size': ['interpolate', ['linear'], ['zoom'], MAP_TOKENS.zoom.platforms, 8, 18, 10],
    },
    paint: {
        'text-color': '#64748b',
        'text-halo-color': MAP_TOKENS.colors.stroke,
        'text-halo-width': 1,
        'text-halo-blur': 0.2,
    },
} satisfies Pick<SymbolLayerSpecification, 'layout' | 'paint'>;

export const stopEntrances: SymbolLayerSpecification = {
    id: MAP_LAYERS.STOP_ENTRANCES,
    type: 'symbol',
    source: MAP_SOURCES.STOPS,
    filter: IS_ENTRANCE,
    // Not before the platforms: an entrance's name would push the station badges out of placement.
    minzoom: MAP_TOKENS.zoom.platforms,
    layout: {
        ...PLACE_LABEL.layout,
        'text-field': ['get', 'stop_name'],
        'text-letter-spacing': 0.1,
        'text-transform': 'uppercase',
        'text-variable-anchor': ['top', 'bottom', 'left', 'right'],
        'text-radial-offset': 1.2,
        'text-padding': 10,
        'text-allow-overlap': false,
        'text-ignore-placement': false,
        'symbol-sort-key': 10
    },
    paint: {
        ...PLACE_LABEL.paint,
        'text-opacity': ['interpolate', ['linear'], ['zoom'], MAP_TOKENS.zoom.platforms, 0, MAP_TOKENS.zoom.platforms + 0.5, 1]
    }
};

// -----------------------------------------------------------------------------
// VEHICLES (Factories)
// -----------------------------------------------------------------------------

export const getVehicleColorExpression = (colorVehiclesByDelay: boolean): ExpressionSpecification => {
    if (!colorVehiclesByDelay) {
        return ROUTE_COLOR;
    }
    const unknownColor = DELAY_TIERS.filter(tier => tier.includesUnknown)[0].color;
    const expression: unknown[] = ['case', ['any', ['!', ['has', 'delay']], ['==', ['get', 'delay'], null]], unknownColor];
    for (const tier of DELAY_TIERS.slice(0, -1)) {
        expression.push(['<=', ['to-number', ['get', 'delay']], tier.maxDelayS], tier.color);
    }
    expression.push(DELAY_TIERS[DELAY_TIERS.length - 1].color);
    return expression as ExpressionSpecification;
};

export const getDelayFilterExpression = (delayFilter: string[]): ExpressionSpecification | null => {
    if (!delayFilter || delayFilter.length === 0) {
        return null;
    }
    const delay: ExpressionSpecification = ['to-number', ['get', 'delay']];
    const conditions = DELAY_TIERS.flatMap((tier, i): ExpressionSpecification[] => {
        if (!delayFilter.includes(tier.key)) return [];
        const bounds: ExpressionSpecification[] = [];
        if (i > 0) bounds.push(['>', delay, DELAY_TIERS[i - 1].maxDelayS]);
        if (Number.isFinite(tier.maxDelayS)) bounds.push(['<=', delay, tier.maxDelayS]);
        const inBand: ExpressionSpecification = ['all', ['!=', ['get', 'delay'], null], ...bounds];
        return [tier.includesUnknown ? ['any', ['!', ['has', 'delay']], ['==', ['get', 'delay'], null], inBand] : inBand];
    });
    if (conditions.length === 0) {
        return null;
    }
    return ['any', ...conditions];
};

const createVehicleLayers = (sourceId: string, ids: { point: string; direction: string; label: string }, shrinkToDots = false) => {
    const { dots, labels } = MAP_TOKENS.zoom.vehicleDots;
    const minzoom = shrinkToDots ? labels.from : undefined;
    const labelOpacity: number | ExpressionSpecification = shrinkToDots ? ['interpolate', ['linear'], ['zoom'], labels.from, 0, labels.to, 1] : 1;
    const arrowOpacity: ExpressionSpecification = [
        'case',
        ['any',
            ['!', ['has', 'bearing']],
            ['==', ['get', 'bearing'], null],
            ['==', ['to-string', ['get', 'bearing']], ''],
            ['==', ['to-number', ['coalesce', ['get', 'bearing'], 0]], 0]
        ],
        0,
        1
    ];
    const point: CircleLayerSpecification = {
        id: ids.point,
        type: 'circle',
        source: sourceId,
        paint: {
            'circle-radius': shrinkToDots
                ? ['interpolate', ['linear'], ['zoom'], dots, 2, labels.from, 4.5, labels.to, 9, MAP_TOKENS.zoom.vehicles.max, 14]
                : ['interpolate', ['linear'], ['zoom'], MAP_TOKENS.zoom.vehicles.min, 8, MAP_TOKENS.zoom.vehicles.max, 14],
            'circle-color': ROUTE_COLOR,
            'circle-stroke-width': shrinkToDots ? ['interpolate', ['linear'], ['zoom'], dots, 0.75, labels.to, 1.5] : 1.5,
            'circle-stroke-color': MAP_TOKENS.colors.vehicleRim,
            'circle-opacity': 1
        }
    };

    const direction: SymbolLayerSpecification = {
        id: ids.direction,
        type: 'symbol',
        source: sourceId,
        ...(minzoom !== undefined && { minzoom }),
        layout: {
            'icon-image': MAP_ICONS.VEHICLE_ARROW,
            'icon-size': ['interpolate', ['linear'], ['zoom'], 11, 0.2, 16, 0.4],
            'icon-rotate': ['to-number', ['coalesce', ['get', 'bearing'], 0]],
            'icon-rotation-alignment': 'map',
            'icon-allow-overlap': true,
            'icon-ignore-placement': true,
            'icon-offset': [0, -48],
            'icon-anchor': 'center'
        },
        paint: {
            'icon-color': ROUTE_COLOR,
            'icon-opacity': shrinkToDots ? ['interpolate', ['linear'], ['zoom'], labels.from, 0, labels.to, arrowOpacity] : arrowOpacity
        }
    };

    const label: SymbolLayerSpecification = {
        id: ids.label,
        type: 'symbol',
        source: sourceId,
        ...(minzoom !== undefined && { minzoom }),
        layout: {
            'text-field': ['to-string', ['coalesce', ['get', 'route_short_name'], '']],
            'text-font': MAP_FONT_STACK,
            'text-size': ['interpolate', ['linear'], ['zoom'], MAP_TOKENS.zoom.vehicles.min, 9, 16, 13],
            'text-allow-overlap': true,
            'text-ignore-placement': true,
            'text-anchor': 'center'
        },
        paint: {
            'text-color': MAP_TOKENS.colors.vehicleLabelText,
            'text-halo-color': MAP_TOKENS.colors.stroke,
            'text-halo-width': 1.2,
            'text-halo-blur': 0.4,
            'text-opacity': labelOpacity
        }
    };

    return { point, direction, label };
};

export const { point: vehicleSelectedPoint, direction: vehicleSelectedDirection, label: vehicleSelectedLabel } = createVehicleLayers(MAP_SOURCES.SELECTED_VEHICLE, { point: MAP_LAYERS.SELECTED_VEHICLE_POINT, direction: MAP_LAYERS.SELECTED_VEHICLE_DIRECTION, label: MAP_LAYERS.SELECTED_VEHICLE_LABEL });
const fleetLayers = createVehicleLayers(MAP_SOURCES.VEHICLES, { point: MAP_LAYERS.VEHICLE_POINTS, direction: MAP_LAYERS.VEHICLE_DIRECTIONS, label: MAP_LAYERS.VEHICLE_LABELS }, true);
export const { direction: vehicleDirections, label: vehicleLabels } = fleetLayers;
/** The fleet as plain dots, drawn under the basemap's labels so place names stay readable over a dense fleet. */
export const vehicleDots: CircleLayerSpecification = { ...fleetLayers.point, id: MAP_LAYERS.VEHICLE_DOTS, maxzoom: MAP_TOKENS.zoom.vehicleDots.labels.from };
/** The fleet once its line numbers show, over everything but the stops. */
export const vehiclePoints: CircleLayerSpecification = { ...fleetLayers.point, minzoom: MAP_TOKENS.zoom.vehicleDots.labels.from };

// Specific to selected vehicle
export const vehicleSelectedPulse: CircleLayerSpecification = {
    id: MAP_LAYERS.SELECTED_VEHICLE_PULSE,
    type: 'circle',
    source: MAP_SOURCES.SELECTED_VEHICLE,
    paint: {
        'circle-radius': 0,
        'circle-opacity': 0,
        'circle-color': ROUTE_COLOR
    }
};

// -----------------------------------------------------------------------------
// ROUTES
// -----------------------------------------------------------------------------

const isTraversedSegment: ExpressionSpecification = ['==', ['get', 'status'], 'traversed'];

/** Outlines both parts of the route line, so a feed colour close to the map background (Brno's black night lines) stays visible. */
type NetworkValue = number | ExpressionSpecification;

const networkZoomRamp = (min: NetworkValue, max: NetworkValue): ExpressionSpecification =>
    ['interpolate', ['exponential', MAP_TOKENS.network.zoomCurve], ['zoom'], MAP_TOKENS.network.zoom.min, min, MAP_TOKENS.network.zoom.max, max];

const IS_METRO_LINE: ExpressionSpecification = ['==', ['get', 'route_type'], 1];
const networkWidth = (extra: number): [ExpressionSpecification, ExpressionSpecification] => {
    const { metroWidth, width } = MAP_TOKENS.network;
    return [
        ['case', IS_METRO_LINE, metroWidth.min + extra, width.min + extra],
        ['case', IS_METRO_LINE, metroWidth.max + extra, width.max + extra],
    ];
};

/**
 * The city's network (metro lines, or merged tram or trolleybus tracks), drawn beneath everything else at
 * every zoom; `dimmed` while a route is shown, without `hiddenLine`, the shown route's own metro line,
 * which would tint its travelled part. `colors` lists every colour drawn, for the dimmed palette.
 */
export const createNetworkLayers = (
    theme: 'dark' | 'light',
    dimmed: boolean,
    hiddenLine: string | null,
    colors: readonly string[],
): [LineLayerSpecification, LineLayerSpecification] => {
    const { dimTarget, dimmedMix } = MAP_TOKENS.network;
    const dimmedOf = Object.fromEntries(colors.map(c => [c, mixHex(c, dimTarget[theme], dimmedMix[theme])]));
    const lineColor: ExpressionSpecification = dimmed
        ? ['to-color', ['get', ['get', 'route_color'], ['literal', dimmedOf]], dimTarget[theme]]
        : ['to-color', ['get', 'route_color']];
    const layout: LineLayerSpecification['layout'] = { 'line-join': 'round', 'line-cap': 'round' };
    const filter: FilterSpecification = ['!=', ['get', 'name'], hiddenLine ?? ''];
    return [
        {
            id: MAP_LAYERS.NETWORK_LINE_CASING,
            type: 'line',
            source: MAP_SOURCES.NETWORK_LINES,
            filter,
            layout,
            paint: {
                'line-color': theme === 'dark' ? '#000000' : '#ffffff',
                'line-width': networkZoomRamp(...networkWidth(MAP_TOKENS.network.casingExtra)),
                // Only metro is cased; on grey roads a casing's dark edges make a thin line read darker.
                'line-opacity': dimmed ? 0 : ['case', IS_METRO_LINE, 1, 0],
            },
        },
        {
            id: MAP_LAYERS.NETWORK_LINE,
            type: 'line',
            source: MAP_SOURCES.NETWORK_LINES,
            filter,
            layout,
            paint: {
                'line-color': lineColor,
                'line-width': networkZoomRamp(...networkWidth(0)),
            },
        },
    ];
};

export const routeLineCasing: LineLayerSpecification = {
    id: MAP_LAYERS.ROUTE_LINE_CASING,
    type: 'line',
    source: MAP_SOURCES.ROUTE_SHAPE,
    filter: ['==', ['geometry-type'], 'LineString'],
    layout: {
        'line-join': 'round',
        'line-cap': 'round'
    },
    paint: {
        'line-color': '#71717a',
        'line-width': ['interpolate', ['linear'], ['zoom'],
            MAP_TOKENS.zoom.vehicles.min, ['case', isTraversedSegment, 4 * MAP_TOKENS.route.traversedWidthScale, 4],
            MAP_TOKENS.zoom.vehicles.max, ['case', isTraversedSegment, 8 * MAP_TOKENS.route.traversedWidthScale, 8],
        ],
        'line-opacity': ['case', isTraversedSegment, MAP_TOKENS.route.traversedCasingOpacity, 0.8]
    }
};

/** The route line; its travelled part is a flat washed-out shade of `routeColor` for `theme`. */
export const createRouteLine = (routeColor: string | null, theme: 'dark' | 'light'): LineLayerSpecification => {
    const traversedColor = routeColor ? mixHex(routeColor, MAP_TOKENS.route.traversedTarget[theme], MAP_TOKENS.route.traversedMix[theme]) : null;
    return {
        id: MAP_LAYERS.ROUTE_LINE,
        type: 'line',
        source: MAP_SOURCES.ROUTE_SHAPE,
        filter: ['==', ['geometry-type'], 'LineString'],
        layout: {
            'line-join': 'round',
            'line-cap': 'round'
        },
        paint: {
            'line-color': traversedColor
                ? ['case', isTraversedSegment, traversedColor, ROUTE_COLOR]
                : ROUTE_COLOR,
            'line-width': ['interpolate', ['linear'], ['zoom'],
                MAP_TOKENS.zoom.vehicles.min, ['case', isTraversedSegment, 2.5 * MAP_TOKENS.route.traversedWidthScale, 2.5],
                MAP_TOKENS.zoom.vehicles.max, ['case', isTraversedSegment, 6 * MAP_TOKENS.route.traversedWidthScale, 6],
            ],
            'line-opacity': traversedColor ? 1 : ['case', isTraversedSegment, 0.4, 1.0]
        }
    };
};

const createRouteNodeLayer = (id: string, isTerminal: boolean): CircleLayerSpecification => {
    return {
        id,
        type: 'circle',
        source: MAP_SOURCES.ROUTE_SHAPE,
        filter: ['all', 
            ['==', ['geometry-type'], 'Point'],
            ['==', ['get', 'is_terminal'], isTerminal]
        ],
        paint: {
            'circle-radius': ['interpolate', ['linear'], ['zoom'], 
                MAP_TOKENS.zoom.vehicles.min, isTerminal ? 5 : 2.5, 
                MAP_TOKENS.zoom.vehicles.max, isTerminal ? 7 : 4.5
            ],
            'circle-color': MAP_TOKENS.colors.routeDefault,
            'circle-stroke-width': isTerminal ? 2.5 : 1.5,
            'circle-stroke-color': ROUTE_COLOR,
            'circle-opacity': 1
        }
    };
};

export const routeStops = createRouteNodeLayer(MAP_LAYERS.ROUTE_STOPS, false);
export const routeTerminals = createRouteNodeLayer(MAP_LAYERS.ROUTE_TERMINALS, true);

// -----------------------------------------------------------------------------
// USER LOCATION
// -----------------------------------------------------------------------------

export const userLocationPulse: CircleLayerSpecification = {
    id: MAP_LAYERS.USER_LOCATION_PULSE,
    type: 'circle',
    source: MAP_SOURCES.USER_LOCATION,
    paint: {
        'circle-radius': ['interpolate', ['linear'], ['zoom'], 10, 15, 15, 30],
        'circle-color': '#3b82f6',
        'circle-opacity': 0.15,
    }
};

export const userLocationPoint: CircleLayerSpecification = {
    id: MAP_LAYERS.USER_LOCATION_POINT,
    type: 'circle',
    source: MAP_SOURCES.USER_LOCATION,
    paint: {
        'circle-radius': 7,
        'circle-color': '#3b82f6',
        'circle-stroke-width': 2,
        'circle-stroke-color': '#FFFFFF'
    }
};

// -----------------------------------------------------------------------------
// POINTS OF SALE
// -----------------------------------------------------------------------------

export const pointsOfSaleIcons: SymbolLayerSpecification = {
    id: MAP_LAYERS.POINTS_OF_SALE,
    type: 'symbol',
    source: MAP_SOURCES.POINTS_OF_SALE,
    minzoom: 16,
    layout: {
        'icon-image': [
            'match',
            ['get', 'type'],
            'ticketMachine', MAP_ICONS.POS_MACHINE,
            'informationCenter', MAP_ICONS.POS_INFO,
            'ticketOfficeMetro', MAP_ICONS.POS_OFFICE,
            'trainStation', MAP_ICONS.POS_OFFICE,
            'carrierOffice', MAP_ICONS.POS_OFFICE,
            MAP_ICONS.POS_MACHINE
        ],
        'icon-size': [
            'interpolate',
            ['linear'],
            ['zoom'],
            16, 0.35,
            18, 0.52
        ],
        'icon-allow-overlap': false,
        'text-field': ['step', ['zoom'], '', 17.5, ['get', 'name']],
        'text-font': MAP_FONT_STACK,
        'text-size': ['interpolate', ['linear'], ['zoom'], 17.5, 9.5, 19, 11],
        'text-offset': [0, 2.2],
        'text-anchor': 'top',
        'text-max-width': 7,
        'text-letter-spacing': 0.1,
        'text-optional': true,
        'symbol-sort-key': 100
    },
    paint: {
        'icon-opacity': 0.9,
        'text-color': POS_LABEL_COLORS.dark.text,
        'text-halo-color': POS_LABEL_COLORS.dark.halo,
        'text-halo-width': 1.5
    }
};

// -----------------------------------------------------------------------------
// ALERTS
// -----------------------------------------------------------------------------

/** Placed alerts (Brno's diversions): a sign standing on its point, its title beside the sign from close in. */
export const alertMarkers: SymbolLayerSpecification = {
    id: MAP_LAYERS.ALERTS,
    type: 'symbol',
    source: MAP_SOURCES.ALERTS,
    minzoom: MAP_CAMERA.CITY_OVERVIEW_ZOOM,
    layout: {
        'icon-image': ['concat', MAP_ICONS.ALERT_MARKER_PREFIX, ['get', 'kind'], ':', ['get', 'tone']],
        'icon-size': ['interpolate', ['linear'], ['zoom'], 12, 0.7, 14, 0.85, 17, 1],
        'icon-anchor': 'bottom',
        'icon-allow-overlap': true,
        'icon-ignore-placement': true,
        'text-field': ['step', ['zoom'], '', 15, ['get', 'title']],
        'text-font': MAP_FONT_STACK,
        'text-size': ['interpolate', ['linear'], ['zoom'], 15, 10, 18, 12],
        // Beside the sign or above it, wherever the station's name leaves room; never on the stop under its leg.
        'text-variable-anchor-offset': ['left', [1.8, -2.6], 'right', [-1.8, -2.6], 'bottom', [0, -4.6]],
        'text-max-width': 9,
        'text-optional': true,
    },
    paint: {
        'text-color': ALERT_MARKER.LABEL.dark.text,
        'text-halo-color': ALERT_MARKER.LABEL.dark.halo,
        'text-halo-width': 1.5,
    }
};

// -----------------------------------------------------------------------------
// INDOOR (station floor plans)
// -----------------------------------------------------------------------------

/** The feature property holding a floor plan feature's floors as `;-1;0;` tokens. */
export const INDOOR_LEVELS_PROPERTY = 'lvs';

const INDOOR_COLORS = {
    dark: {
        dim: '#05070b', floor: '#373c48', floorEdge: '#5b6375', platform: '#2b3550', platformEdge: '#4b5b85',
        unit: '#4a3a5c', unitEdge: '#6d5888', wall: '#8a93a6', footway: '#7dd3fc', stairs: '#9aa3b5',
        elevator: '#c9ced8', halo: '#0b0d12',
    },
    light: {
        dim: '#ffffff', floor: '#e4e6eb', floorEdge: '#b9bec9', platform: '#d5ddf0', platformEdge: '#9fb0d6',
        unit: '#e7dcf2', unitEdge: '#b9a3d1', wall: '#7c8496', footway: '#0284c7', stairs: '#6b7384',
        elevator: '#4b5262', halo: '#ffffff',
    },
} as const;

const INDOOR_DIM_OPACITY = { dark: 0.5, light: 0.55 } as const;

/** A platform mapped as a line, drawn about as wide as a real one. */
const PLATFORM_LINE_WIDTH: ExpressionSpecification = ['interpolate', ['exponential', 2], ['zoom'], 16, 4, 19, 28];

const INDOOR_POLYGON: ExpressionSpecification = ['in', ['geometry-type'], ['literal', ['Polygon', 'MultiPolygon']]];
const indoorKindIs = (...kinds: string[]): ExpressionSpecification => ['in', ['get', 'k'], ['literal', kinds]];

/**
 * Station floor plans showing one floor: `levelToken` is that floor's token in `INDOOR_LEVELS_PROPERTY`.
 * The dim layer greys the basemap out under the plan while `hasPlan`.
 */
export const createIndoorLayers = (
    theme: 'dark' | 'light',
    levelToken: string,
    minzoom: number,
    hasPlan: boolean,
): [BackgroundLayerSpecification, ...(FillLayerSpecification | LineLayerSpecification | SymbolLayerSpecification)[]] => {
    const c = INDOOR_COLORS[theme];
    const onLevel: ExpressionSpecification = ['in', levelToken, ['get', INDOOR_LEVELS_PROPERTY]];
    const base = { source: MAP_SOURCES.INDOOR, minzoom } as const;
    return [
        {
            id: MAP_LAYERS.INDOOR_DIM,
            type: 'background',
            minzoom,
            layout: { visibility: hasPlan ? 'visible' : 'none' },
            paint: { 'background-color': c.dim, 'background-opacity': INDOOR_DIM_OPACITY[theme] },
        },
        {
            ...base,
            id: MAP_LAYERS.INDOOR_FLOOR,
            type: 'fill',
            filter: ['all', onLevel, INDOOR_POLYGON, indoorKindIs('area', 'room', 'corridor', 'footway')],
            paint: { 'fill-color': c.floor, 'fill-outline-color': c.floorEdge },
        },
        {
            ...base,
            id: MAP_LAYERS.INDOOR_PLATFORM,
            type: 'fill',
            filter: ['all', onLevel, INDOOR_POLYGON, indoorKindIs('platform')],
            paint: { 'fill-color': c.platform, 'fill-outline-color': c.platformEdge },
        },
        {
            ...base,
            // Many platforms are mapped as a line along the track, not as an area.
            id: MAP_LAYERS.INDOOR_PLATFORM_LINE,
            type: 'line',
            filter: ['all', onLevel, ['==', ['geometry-type'], 'LineString'], indoorKindIs('platform')],
            layout: { 'line-cap': 'round' },
            paint: { 'line-color': c.platform, 'line-width': PLATFORM_LINE_WIDTH },
        },
        {
            ...base,
            id: MAP_LAYERS.INDOOR_UNIT,
            type: 'fill',
            filter: ['all', onLevel, INDOOR_POLYGON, indoorKindIs('shop', 'toilets')],
            paint: { 'fill-color': c.unit, 'fill-outline-color': c.unitEdge },
        },
        {
            ...base,
            id: MAP_LAYERS.INDOOR_WALL,
            type: 'line',
            // Walls, and the outlines of spaces mapped as open lines rather than areas.
            filter: ['any',
                ['all', onLevel, indoorKindIs('wall')],
                ['all', onLevel, ['==', ['geometry-type'], 'LineString'], indoorKindIs('area', 'room', 'corridor', 'shop')],
            ],
            paint: { 'line-color': c.wall, 'line-width': 1.5 },
        },
        {
            ...base,
            id: MAP_LAYERS.INDOOR_FOOTWAY,
            type: 'line',
            filter: ['all', onLevel, ['==', ['geometry-type'], 'LineString'], indoorKindIs('footway')],
            paint: { 'line-color': c.footway, 'line-opacity': 0.5, 'line-width': 1.5, 'line-dasharray': [2, 1.5] },
        },
        {
            ...base,
            id: MAP_LAYERS.INDOOR_STAIRS,
            type: 'line',
            filter: ['all', onLevel, indoorKindIs('steps', 'escalator')],
            // Short dashes across a wide line read as treads.
            paint: {
                'line-color': c.stairs,
                'line-width': ['interpolate', ['linear'], ['zoom'], 16, 2.5, 19, 6],
                'line-dasharray': [0.25, 0.35],
            },
        },
        {
            ...base,
            id: MAP_LAYERS.INDOOR_ELEVATOR,
            type: 'symbol',
            filter: ['all', onLevel, indoorKindIs('elevator')],
            layout: {
                'icon-image': MAP_ICONS.INDOOR_ELEVATOR,
                'icon-size': ['interpolate', ['linear'], ['zoom'], 16, 0.25, 19, 0.45],
                'icon-allow-overlap': true,
            },
            paint: { 'icon-color': c.elevator, 'icon-halo-color': c.halo, 'icon-halo-width': 1.5 },
        },
        {
            ...base,
            id: MAP_LAYERS.INDOOR_POINT,
            type: 'symbol',
            minzoom: minzoom + 1,
            filter: ['all', onLevel, ['==', ['geometry-type'], 'Point'], indoorKindIs('toilets', 'tickets')],
            layout: {
                'icon-image': ['match', ['get', 'k'], 'toilets', MAP_ICONS.INDOOR_TOILETS, MAP_ICONS.INDOOR_TICKETS],
                'icon-size': ['interpolate', ['linear'], ['zoom'], 17, 0.3, 19, 0.45],
                'icon-allow-overlap': true,
            },
            paint: { 'icon-color': c.elevator, 'icon-halo-color': c.halo, 'icon-halo-width': 1.5 },
        },
        {
            ...base,
            id: MAP_LAYERS.INDOOR_LABEL,
            type: 'symbol',
            minzoom: minzoom + 1,
            filter: ['all', onLevel, ['has', 'name'], indoorKindIs('platform', 'room', 'shop')],
            layout: { ...PLACE_LABEL.layout, 'text-field': ['get', 'name'], 'text-max-width': 8 },
            paint: { ...PLACE_LABEL.paint, 'text-halo-color': MAP_LABEL_HALO[theme] },
        },
    ];
};

/**
 * Street-level platforms (tram and train), drawn like a floor plan's platforms beside every stop, hidden
 * while `visible` is false; laid under the floor plans, above their dimming.
 */
export const createPlatformLayers = (theme: 'dark' | 'light', minzoom: number, visible: boolean): [FillLayerSpecification, LineLayerSpecification] => {
    const c = INDOOR_COLORS[theme];
    const visibility = visible ? 'visible' : 'none';
    return [
        {
            id: MAP_LAYERS.PLATFORMS_AREA,
            type: 'fill',
            source: MAP_SOURCES.PLATFORMS,
            minzoom,
            filter: INDOOR_POLYGON,
            layout: { visibility },
            paint: { 'fill-color': c.platform, 'fill-outline-color': c.platformEdge },
        },
        {
            id: MAP_LAYERS.PLATFORMS_LINE,
            type: 'line',
            source: MAP_SOURCES.PLATFORMS,
            minzoom,
            filter: ['==', ['geometry-type'], 'LineString'],
            layout: { 'line-cap': 'round', visibility },
            paint: { 'line-color': c.platform, 'line-width': PLATFORM_LINE_WIDTH },
        },
    ];
};
