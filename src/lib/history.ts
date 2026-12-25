import { navigate as browserNavigate, useLocationProperty } from 'wouter/use-browser-location';

/**
 * Stamped onto every history entry the app pushes. `depth` 0 is the entry the app was opened on
 * (deep link, reload, PWA cold start), where `history.back()` would leave the app; `from` is the
 * path that pushed this entry, which lets a close unwind its own entry instead of adding one.
 */
interface AppHistoryState {
    depth: number;
    from: string | null;
    /** The region selected while the entry was open, which a reload keeps; absent on one a link from outside opened. */
    region?: string;
}

/** The app's own entry fields, which callers still type-check: another script may have pushed any state. */
const readState = (): Partial<Record<keyof AppHistoryState, unknown>> | null => {
    const state: unknown = typeof window === 'undefined' ? null : window.history.state;
    return typeof state === 'object' && state !== null ? state : null;
};

/** The path the current entry was opened from, when the app recorded one. */
const readFrom = (): string | null => {
    const from = readState()?.from;
    return typeof from === 'string' ? from : null;
};

const getHistoryDepth = (): number => {
    const depth = readState()?.depth;
    return typeof depth === 'number' ? depth : 0;
};

/** The region the current entry was last open in; null on one just opened by a link from outside. */
export const entryRegion = (): string | null => {
    const region = readState()?.region;
    return typeof region === 'string' ? region : null;
};

/** Notes the selected region on the current entry, for a reload to return to it. */
export const stampRegion = (region: string): void => {
    if (entryRegion() !== region) window.history.replaceState({ ...readState(), region }, '');
};

/** Stamps depth `0` onto the entry the app booted on. Call once, before React renders. */
export const initHistoryDepth = (): void => {
    if (typeof window === 'undefined' || typeof readState()?.depth === 'number') return;
    window.history.replaceState({ ...readState(), depth: 0, from: null } satisfies Omit<AppHistoryState, 'region'>, '');
};

/**
 * Drop-in for wouter's `navigate` that keeps the depth stamp on every entry. Navigating to the path
 * already shown replaces it, so repeated taps cannot stack entries that `history.back()` would sit on.
 */
export const navigate = (to: string, options?: { replace?: boolean }): void => {
    const replace = options?.replace === true || to === window.location.pathname;
    const depth = replace ? getHistoryDepth() : getHistoryDepth() + 1;
    const from = replace ? readFrom() : window.location.pathname;
    const region = entryRegion() ?? undefined;
    browserNavigate(to, { replace, state: { depth, from, region } satisfies AppHistoryState });
};

/** Rewrites the current URL (map camera params, consumed query flags) without dropping the depth stamp. */
export const replaceUrl = (url: string): void => {
    window.history.replaceState(readState(), '', url);
};

/** `/`, `/:city` — the map with no panel over it. Anything longer is a detail route. */
const isMapRoot = (path: string): boolean => path.split('/').filter(Boolean).length <= 1;

/**
 * Closes a detail view. When its own entry was opened from the bare map, that entry is unwound, so
 * opening and closing a panel leaves the history stack exactly as it was.
 */
export const closeDetail = (fallback: string): void => {
    const from = readFrom();
    if (getHistoryDepth() > 0 && from !== null && isMapRoot(from)) {
        window.history.back();
    } else {
        navigate(fallback, { replace: true });
    }
};

/** Browser back while in-app history remains, otherwise a replace onto `fallback`. */
export const goBack = (fallback: string): void => {
    if (getHistoryDepth() > 0) {
        window.history.back();
    } else {
        navigate(fallback, { replace: true });
    }
};

/**
 * The view `history.back()` would return to, or `null` when that is the bare map or nothing of ours.
 * A panel opened straight from the map has no back target: closing it is what the close button is for.
 */
const backTarget = (): string | null => {
    const from = readFrom();
    if (getHistoryDepth() < 1 || !from || isMapRoot(from)) return null;
    return from;
};

const noBackTarget = () => null;

/** Re-renders on every history change, so a back affordance can follow the real stack. */
export const useBackTarget = (): string | null => useLocationProperty(backTarget, noBackTarget);
