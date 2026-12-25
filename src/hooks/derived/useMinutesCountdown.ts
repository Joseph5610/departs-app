import { useTranslation } from 'react-i18next';
import { DEPARTURES_CONFIG } from '@/config/transit';
import { UI_TIMING_MS } from '@/config/ui';
import { useOpenedCity } from '@/hooks/useOpenedCity';
import { useNowEvery } from '@/hooks/useNow';
import { useCityConfig } from '@/hooks/data/useCities';
import { minutesCountdown, formatTimetableClock, type MinutesCountdown } from '@/domain/time';

/** A glanceable countdown to `timestamp` and its text: "Now", whole minutes below an hour, then the city clock time. */
export const useMinutesCountdown = (timestamp: string): { countdown: MinutesCountdown; label: string } => {
    const { t } = useTranslation();
    const { timezone } = useCityConfig(useOpenedCity());
    const now = useNowEvery(UI_TIMING_MS.MINUTES_TICK);
    const countdown = minutesCountdown(timestamp, now, DEPARTURES_CONFIG.COUNTDOWN_MINUTES_LIMIT);
    const label = countdown.kind === 'now' ? t('map.departures.now')
        : countdown.kind === 'minutes' ? t('map.departures.minutes', { count: countdown.minutes })
        : formatTimetableClock(timestamp, timezone);
    return { countdown, label };
};
