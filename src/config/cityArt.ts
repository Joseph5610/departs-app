const files = import.meta.glob<string>('@/assets/cities/*.webp', { query: '?inline', import: 'default', eager: true });

/**
 * Each city's landmark as a CSS mask, by slug. Inlined, as a mask paints nothing until its file arrives; WebP, as
 * Safari blurs an SVG image that has a `<mask>` inside.
 */
export const CITY_ART_MASKS: Record<string, string> = Object.fromEntries(
    Object.entries(files).map(([path, dataUri]) => [path.replace(/^.*\/|\.\w+$/g, ''), `url("${dataUri}")`]),
);
