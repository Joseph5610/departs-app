import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';
import { DEPARTURES_CONFIG } from '@/config/transit';
import { UI_TIMING_MS } from '@/config/ui';
import { useOpenedCity } from '@/hooks/useOpenedCity';
import { useNowEvery } from '@/hooks/useNow';
import { useCityConfig } from '@/hooks/data/useCities';
import { minutesCountdown, splitMinutes, type MinutesCountdown } from '@/domain/time';
import { clockTimeIn } from '@shared/time';

/** Hours and minutes as text, the same everywhere: "49 min" within the hour, "1 h 49 min" beyond it. */
export const formatDuration = ({ hours, minutes }: { hours: number; minutes: number }, t: TFunction): string => {
    if (hours === 0) return t('map.departures.minutes', { count: minutes });
    return minutes === 0 ? t('map.departures.hours', { hours }) : t('map.departures.hoursMinutes', { hours, minutes });
};

/** `formatDuration` of whole minutes. */
export const formatMinutes = (total: number, t: TFunction): string => formatDuration(splitMinutes(total), t);

/** A glanceable countdown to `timestamp` and its text: "Now", whole minutes below an hour, then the city clock time. */
export const useMinutesCountdown = (timestamp: string): { countdown: MinutesCountdown; label: string } => {
    const { t } = useTranslation();
    const { timezone } = useCityConfig(useOpenedCity());
    const now = useNowEvery(UI_TIMING_MS.MINUTES_TICK);
    const countdown = minutesCountdown(timestamp, now, DEPARTURES_CONFIG.COUNTDOWN_MINUTES_LIMIT);
    const label = countdown.kind === 'now' ? t('map.departures.now')
        : countdown.kind === 'minutes' ? formatMinutes(countdown.minutes, t)
        : clockTimeIn(timezone, Date.parse(timestamp));
    return { countdown, label };
};
