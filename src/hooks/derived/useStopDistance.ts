import { useMemo } from 'react';
import type { TFunction } from 'i18next';
import { useGeolocationStore } from '@/state/geolocationStore';
import { formatMinutes } from './useMinutesCountdown';
import { getStopDistanceInfo, type StopDistanceInfo } from '@/domain/stops';

/** A stop's distance in its short form, which fits beside a stop name on a phone ("5 min", "780 m", "2,3 km", "23 km"). */
export const formatStopDistance = (info: StopDistanceInfo, t: TFunction, locale?: string): string => {
    if (info.isAtStop) return t('map.departures.atStopShort');
    if (info.isReasonableWalkingDistance) return formatMinutes(info.time, t);
    if (info.distance < 1000) return t('map.departures.meters', { distance: info.distance });
    const km = info.distance / 1000;
    const digits = km < 10 ? 1 : 0;
    const formatted = new Intl.NumberFormat(locale, { minimumFractionDigits: digits, maximumFractionDigits: digits }).format(km);
    return t('map.departures.kilometers', { distance: formatted });
};

/**
 * Calculates the current distance and walking time from the user's location
 * to `coordinates`, and whether the user is already there.
 */
export const useStopDistance = (coordinates: [number, number] | undefined): StopDistanceInfo | null => {
    const userLocation = useGeolocationStore(s => s.userLocation);
    const accuracyM = useGeolocationStore(s => s.accuracyM);

    return useMemo(
        () => getStopDistanceInfo(userLocation, coordinates, accuracyM),
        [coordinates, userLocation, accuracyM]
    );
};
