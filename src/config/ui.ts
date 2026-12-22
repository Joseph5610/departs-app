import type { HomeSectionId } from '@/types';
import type { DelayStatus } from '@/domain/delay';
export const FALLBACK_ROUTE_COLOR = '#5A5A5A';

export const LAYOUT = {
    /** Must equal Tailwind's `md` breakpoint (48rem), which switches the CSS layout at the same width. */
    MOBILE_BREAKPOINT_PX: 768,
};

/** The desktop detail panel's width: its default, and the limits the user drags it within. */
export const SIDEBAR = {
    MIN_WIDTH_PX: 360,
    /** The default width grows with the viewport up to this share of it, capped at `DEFAULT_MAX_WIDTH_PX`. */
    DEFAULT_VIEWPORT_RATIO: 0.26,
    DEFAULT_MAX_WIDTH_PX: 560,
    MAX_WIDTH_PX: 880,
    /** The panel never covers more than this share of the viewport. */
    MAX_VIEWPORT_RATIO: 0.6,
    /** Arrow keys on the resize handle widen or narrow the panel by this much. */
    KEY_STEP_PX: 40,
};

/** Line alerts listed in the vehicle panel. */
export const VEHICLE_ALERTS = {
    PREVIEW_COUNT: 2,
    /** A "show more" row is only worth it when it hides at least this many alerts. */
    MIN_OVERFLOW: 2,
};

export const PREFERENCES_LIMITS = {
    SEARCH_HISTORY: 5,
    FAVORITE_STOPS: 20,
    FAVORITE_LINES: 20,
};

export const UI_TIMING_MS = {
    /** Lets the closing modal finish its exit animation before the next one opens. */
    MODAL_SWAP_DELAY: 150,
    /** How long a copy button shows its "copied" state. */
    COPIED_FEEDBACK: 2000,
    /** Time a service-worker update check waits for a new version before reporting "up to date". */
    UPDATE_CHECK_WAIT: 2500,
    /** How often minute-precision departure times (the home sheet's) re-render. */
    MINUTES_TICK: 10_000,
};

/** The timeline's vehicle gliding between places, shared with the stop folding away under it so the two move as one. */
export const TIMELINE_GLIDE = { duration: 0.45, ease: [0.32, 0.72, 0, 1] } as const;

/** One beat of the travelling vehicle's light: it runs down to the next stop, which then glows. Both share it to stay in step. */
export const TIMELINE_PULSE = { duration: 1.6, repeat: Infinity, repeatDelay: 0.75, ease: 'easeInOut' } as const;

/** The browser's own bars (Safari's toolbar and tab bar) in each theme: the sheet's opaque material, as hex since not every browser reads oklch. */
export const BROWSER_THEME_COLOR = {
    dark: '#191d24',
    light: '#f2f5f9',
} as const;

/** The mobile sheet's three heights: the peek shows only the search row or a card's header, half, and full, which stops just below the status bar. */
export const SHEET = {
    /** The peek capsule's height at the default text size: its grabber and search row. */
    PEEK_CONTENT_PX: 68,
    /** The peek capsule floats at least this far above the screen's bottom edge. */
    PEEK_BOTTOM_PX: 12,
    /** The home indicator's inset assumed in an installed app, as iOS reports 0 while one launches. */
    STANDALONE_BOTTOM_INSET_PX: 34,
    /** How far the capsule reaches into the home indicator's inset. */
    PEEK_HOME_INDICATOR_OVERLAP_PX: 4,
    HALF: 0.56,
    /** On a short screen half is at least this tall, so a trip's hero and its button clear the toolbar and its fade... */
    HALF_MIN_PX: 412,
    /** ...but never more than this share of the screen. */
    HALF_MAX: 0.75,
    /** Dragged below the peek, the sheet follows the finger at this rate... */
    OVERDRAG_RATE: 0.2,
    /** ...and no further than this. */
    OVERDRAG_MAX_PX: 14,
    /** The morph loop stops after this many frames without movement. */
    MORPH_IDLE_FRAMES: 30,
    /** The content starts fading in at this share of the morph from peek to half... */
    CONTENT_FADE_FROM_MORPH: 0.2,
    /** ...and takes this share of it. */
    CONTENT_FADE_SPAN_MORPH: 0.6,
    /** The controls above the sheet are gone at this share of the way from half to full. */
    CONTROLS_GONE_AT_RISE: 1 / 3,
    /** The toolbar stays open over this first stretch of the list. */
    TOOLBAR_SCROLL_START_PX: 24,
    /** A scroll run in one direction at least this long folds or restores the toolbar. */
    TOOLBAR_SCROLL_RUN_PX: 24,
    /** Gap between the status bar and a fully open sheet, through which the dimmed map shows. */
    FULL_TOP_GAP_PX: 28,
    /** The status bar height assumed where the browser reports no safe area (desktop previews, older phones). */
    FULL_TOP_MIN_INSET_PX: 28,
    /** A pointer that moves less than this between down and up on the grabber is a tap, not a drag. */
    TAP_SLOP_PX: 6,
    /** A sheet drag followed this soon by the app going to the background was the iOS swipe home, and is undone. */
    HOME_GESTURE_UNDO_MS: 1500,
    /** The full height follows the screen only after resizes stop for this long. */
    RESIZE_SETTLE_MS: 150,
};

/** The full-screen departure board. */
export const BOARD_CONFIG = {
    /** Walking times offered, in minutes; 0 turns the walk column off. */
    WALK_OPTIONS_MIN: [0, 3, 5, 10, 15] as const,
    /** Departures listed at most; the board shows what fits. */
    MAX_ROWS: 16,
    /** How long each of a stop's notices stays in the board's footer before the next one. */
    NOTICE_ROTATE_MS: 8000,
};

/** The alerts list: the height of a section heading, pinned over the list's top. */
export const ALERTS_LIST = {
    HEADING_PX: 40,
} as const;

/** Taps and swipes on departure rows. */
export const GESTURES = {
    /** A pointer that moves further than this between press and release scrolled or swiped instead of tapping a departure. */
    TAP_SLOP_PX: 10,
    /** How long a finger rests on a board row before its menu opens. */
    LONG_PRESS_MS: 500,
    /** How far a board row is swiped left before releasing it pins or unpins its line. */
    SWIPE_ACTION_PX: 72,
    /** The furthest a swiped row follows the finger. */
    SWIPE_MAX_PX: 96,
    /** The revealed action block stops this short of the row, leaving a gap. */
    SWIPE_BLOCK_GAP_PX: 8,
    /** The action block is wide enough to show its label from here. */
    SWIPE_LABEL_PX: 56,
    /** How the row and its action block spring back. */
    SWIPE_SETTLE: '320ms cubic-bezier(.32,.72,0,1)',
};

/** Each delay status's colour: early blue, on time green, late red. */
export const DELAY_TONE: Record<DelayStatus, string> = {
    early: 'text-tint-sky',
    onTime: 'text-tint-mint',
    late: 'text-destructive',
};

/** The tinted fill under a delay badge, matching `DELAY_TONE`. */
export const DELAY_FILL: Record<DelayStatus, string> = {
    early: 'bg-tint-sky/10',
    onTime: 'bg-tint-mint/10',
    late: 'bg-destructive/10',
};

/** The mobile home sheet's sections in their default order; a section added later joins a stored layout at its end. */
export const HOME_SECTION_ORDER = ['disruptions', 'favorites', 'nearby', 'network'] as const satisfies readonly HomeSectionId[];

/** The translation key of each home section's title, as the sheet heads it and its editor lists it. */
export const HOME_SECTION_TITLES: Record<HomeSectionId, string> = {
    disruptions: 'home.disruptions',
    favorites: 'favorites.title',
    nearby: 'home.nearby',
    network: 'home.network',
};
