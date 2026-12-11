import type { ExpressionSpecification } from 'maplibre-gl';
import type { RouteType } from '@/types';
import { MAP_ICONS, STOP_HEAT } from '@/config/mapLayers';
import { hexToRgba, mixHex } from '@/lib/color';
import { ROUTE_TYPE_ORDER } from '@/config/transit';

/** A stop's city: its own `city_slug` for a neighbouring network's stop, else the selected city. */
const stopCity = (selectedCity: string): ExpressionSpecification => ['coalesce', ['get', 'city_slug'], selectedCity];

const isStarred = (starredIds: readonly string[]): ExpressionSpecification => ['in', ['get', 'stop_id'], ['literal', starredIds]];

/** The badge image of a stop, in its city's mode colours, starred when its id is in `starredIds`. */
export const stopBadgeImage = (selectedCity: string, starredIds: readonly string[] = []): ExpressionSpecification =>
    ['concat', MAP_ICONS.STOP_BADGE_PREFIX, stopCity(selectedCity), ':',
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

const modeLightColor = (modeColors: Readonly<Record<RouteType, string>>): ExpressionSpecification => {
    const light = (color: string) => mixHex(color, '#ffffff', STOP_HEAT.lights.brighten);
    const ownMode = ROUTE_TYPE_ORDER.flatMap((mode, rank): (ExpressionSpecification | string)[] => [['==', ['coalesce', ['get', 'mode_rank'], -1], rank], light(modeColors[mode])]);
    return ['case', ...ownMode, light(modeColors.unknown)] as ExpressionSpecification;
};

/**
 * A station's light over the haze: its leading mode's colour in its own network's colours (`networks`, a
 * stop without `city_slug` being `ownCity`'s), lightened a little; `ownColors` where its network's are unknown.
 */
export const stopLightColor = (
    ownColors: Readonly<Record<RouteType, string>>,
    networks: ReadonlyArray<{ city: string; colors: Readonly<Record<RouteType, string>> | undefined }>,
    ownCity: string,
): ExpressionSpecification => {
    const byNetwork = networks.flatMap(({ city, colors }): ExpressionSpecification[] =>
        colors && city !== ownCity ? [stopOfNetwork(city, ownCity), modeLightColor(colors)] : []);
    return byNetwork.length === 0 ? modeLightColor(ownColors) : ['case', ...byNetwork, modeLightColor(ownColors)] as ExpressionSpecification;
};

/** Whether a stop is `city`'s, a stop without `city_slug` being `ownCity`'s. */
export const stopOfNetwork = (city: string, ownCity: string): ExpressionSpecification =>
    ['==', ['coalesce', ['get', 'city_slug'], ownCity], city];
