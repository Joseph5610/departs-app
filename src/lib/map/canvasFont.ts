import type { Map } from 'maplibre-gl';

/**
 * Calls `redraw` once `font` has loaded, for canvas images drawn in its fallback before then; not if it already
 * had, if it never loads (offline without a cached copy), or if the map is removed first.
 */
export const redrawOnFontLoad = (map: Map, font: string, redraw: () => void) => {
    if (document.fonts?.check(font) ?? true) return;
    let removed = false;
    map.once('remove', () => { removed = true; });
    document.fonts.load(font).then(() => { if (!removed) redraw(); }, () => {});
};
