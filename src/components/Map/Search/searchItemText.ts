import type { TFunction } from 'i18next';
import type { LineBadgeData } from '@/domain/routes';
import { networkLabelOf } from '@/domain/cities';
import type { PosSearchResult } from '@/domain/pointsOfSale';
import type { ShownHistoryItem, Stop, VehicleFeature } from '@/types';

/** The name a recent search is listed under; a line filter has its badges instead. */
export const historyItemTitle = (item: ShownHistoryItem): string | undefined =>
    item.type === 'stop' ? item.stop?.name ?? item.stop_name :
    item.type === 'place' || item.type === 'pos' ? item.name :
    undefined;

/** The text under a recent search: a stop's platform, a place's address, or "on the map" after a filter's badges. */
export const historyItemSubtitle = (item: ShownHistoryItem, t: TFunction): string | undefined =>
    item.type === 'stop' && item.stop?.code ? t('search.platform', { code: item.stop.code }) :
    item.type === 'place' || item.type === 'pos' ? item.subtitle :
    item.type === 'line' ? t('search.lineOnMap', { count: item.lines.length }) :
    undefined;

/** The second line under a stop result: its platform, when it has one, and a neighbouring network's name. */
export const stopResultSubtitle = (stop: Stop, t: TFunction): string | undefined => {
    const parts = [stop.kind === 'platform' && stop.code ? t('search.platform', { code: stop.code }) : null, stop.city ? networkLabelOf(stop.city) : null].filter(Boolean);
    return parts.length > 0 ? parts.join(' · ') : undefined;
};

/** The second line under a point of sale: its kind and address. */
export const posResultSubtitle = ({ pos }: PosSearchResult, t: TFunction): string =>
    [t(`pos.types.${pos.type}`, pos.type), pos.address].filter(Boolean).join(' · ');

/** The badge of the line a vehicle result is running. */
export const vehicleResultLines = ({ properties: p }: VehicleFeature): LineBadgeData[] =>
    [{ name: String(p.route_short_name), type: p.route_type, route_color: p.route_color }];
