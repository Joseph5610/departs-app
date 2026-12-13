import type { ExpressionSpecification } from 'maplibre-gl';
import { MAP_ICONS, STOP_BADGE, STOP_HEAT } from '@/config/mapLayers';
import { hexToRgba, mixHex } from '@/lib/color';
import { ROUTE_TYPE_ORDER } from '@/config/transit';

const isStarred = (starredIds: readonly string[]): ExpressionSpecification => ['in', ['get', 'stop_id'], ['literal', starredIds]];

/** The badge image of a stop, starred when its id is in `starredIds`. */
export const stopBadgeImage = (starredIds: readonly string[] = []): ExpressionSpecification =>
    ['concat', MAP_ICONS.STOP_BADGE_PREFIX,
        ['case', isStarred(starredIds), '*', ''], ':',
        ['coalesce', ['get', 'platform_code'], ''], ':',
        ['coalesce', ['get', 'badges'], '']];

/** Draw order of overlapping platform badges: by leading mode, a starred one on top so its star stays visible. */
export const platformSortKey = (starredIds: readonly string[]): ExpressionSpecification =>
    ['+', ['coalesce', ['get', 'mode_rank'], 99], ['case', isStarred(starredIds), 1000, 0]];

/** A network's haze colour by density: clear where sparse, `color` muted for `theme`, then its own, lightening at the densest centres. */
export const stopHeatColor = (color: string, theme: 'dark' | 'light'): ExpressionSpecification => {
    const { mix, target } = STOP_HEAT.muted;
    const { sparse, mid, dense, peak, brighten } = STOP_HEAT.ramp;
    const muted = mixHex(color, target[theme], mix[theme]);
    return ['interpolate', ['linear'], ['heatmap-density'],
        0, hexToRgba(muted, 0),
        sparse[0], hexToRgba(muted, sparse[1]),
        mid[0], hexToRgba(muted, mid[1]),
        dense[0], hexToRgba(color, dense[1]),
        1, hexToRgba(mixHex(color, '#ffffff', brighten), peak)];
};

/** A station's light over the haze: its leading mode's colour, lightened a little. */
export const stopLightColor: ExpressionSpecification = ['case',
    ...ROUTE_TYPE_ORDER.flatMap((mode, rank): (ExpressionSpecification | string)[] =>
        [['==', ['coalesce', ['get', 'mode_rank'], -1], rank], mixHex(STOP_BADGE.MODE_COLORS[mode], '#ffffff', STOP_HEAT.lights.brighten)]),
    mixHex(STOP_BADGE.MODE_COLORS.unknown, '#ffffff', STOP_HEAT.lights.brighten)] as ExpressionSpecification;

/** Whether a stop is `city`'s, a stop without `city_slug` being `ownCity`'s. */
export const stopOfNetwork = (city: string, ownCity: string): ExpressionSpecification =>
    ['==', ['coalesce', ['get', 'city_slug'], ownCity], city];
