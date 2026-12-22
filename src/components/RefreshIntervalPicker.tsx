import { useTranslation } from 'react-i18next';
import { usePreferencesStore } from '@/state/preferencesStore';
import { REFRESH_INTERVAL_OPTIONS_S } from '@/config/data';
import { Tabs, OptionsList, OptionsItem } from '@/components/ui/tabs';

/** How often live data refreshes, shared by Settings and the system status modal. */
export const RefreshIntervalPicker = () => {
    const { t } = useTranslation();
    const refreshIntervalS = usePreferencesStore(s => s.refreshIntervalS);
    const setRefreshIntervalS = usePreferencesStore(s => s.actions.setRefreshIntervalS);

    return (
        <Tabs value={String(refreshIntervalS)} onValueChange={(v: string) => {
            const seconds = REFRESH_INTERVAL_OPTIONS_S.find(option => String(option) === v);
            if (seconds) setRefreshIntervalS(seconds);
        }}>
            <OptionsList aria-label={t('settings.refreshInterval.title')} size="sm">
                {REFRESH_INTERVAL_OPTIONS_S.map(seconds => (
                    <OptionsItem key={seconds} value={String(seconds)} data-testid={`refresh-interval-${seconds}`}>{seconds}s</OptionsItem>
                ))}
            </OptionsList>
        </Tabs>
    );
};
