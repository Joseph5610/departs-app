import type { IndoorIndex } from '@/types';
import type { Box } from '@/domain/cities';
import { INDOOR_MAP } from '@/config/map';

const overlaps = (a: Box, b: Box): boolean => a[0] <= b[2] && a[2] >= b[0] && a[1] <= b[3] && a[3] >= b[1];

/**
 * The station whose plan the map shows: of the plans on screen, the one whose centre is nearest the
 * screen's centre. The `shown` one stays until another is clearly nearer (`INDOOR_MAP.SWITCH_RATIO`), so
 * a small move between two stations does not swap their plans. Null without a plan on screen.
 */
export const activeIndoorStation = (index: IndoorIndex, view: Box, shown: string | null): string | null => {
    const centerX = (view[0] + view[2]) / 2;
    const centerY = (view[1] + view[3]) / 2;
    const lngScale = Math.cos(centerY * Math.PI / 180);
    let best: string | null = null;
    let bestDistance = Infinity;
    for (const [id, { bbox }] of Object.entries(index.stations)) {
        if (!overlaps(bbox, view)) continue;
        const toCenter = Math.hypot(((bbox[0] + bbox[2]) / 2 - centerX) * lngScale, (bbox[1] + bbox[3]) / 2 - centerY);
        const distance = id === shown ? toCenter / INDOOR_MAP.SWITCH_RATIO : toCenter;
        if (distance < bestDistance) { best = id; bestDistance = distance; }
    }
    return best;
};

/** The floor shown at a station: the one `picked` there, else street level, else the floor nearest it (the upper one on a tie). */
export const shownIndoorLevel = (levels: readonly number[], picked: number | undefined, streetLevel: number): number => {
    if (picked !== undefined && levels.includes(picked)) return picked;
    let best = levels[0] ?? streetLevel;
    for (const level of levels) {
        const [distance, bestDistance] = [Math.abs(level - streetLevel), Math.abs(best - streetLevel)];
        if (distance < bestDistance || (distance === bestDistance && level > best)) best = level;
    }
    return best;
};

/** The floor above (`up`) or below `level` among `levels` (ascending); null at the top or bottom. */
export const adjacentIndoorLevel = (levels: readonly number[], level: number, direction: 'up' | 'down'): number | null => {
    const index = levels.indexOf(level);
    if (index < 0) return null;
    return levels[direction === 'up' ? index + 1 : index - 1] ?? null;
};
