import { useTranslation } from 'react-i18next';
import { TitleMenu } from '@/components/TitleMenu';
import { networkLabelOf } from '@/domain/cities';
import { useAlerts } from '@/hooks/data/useAlerts';
import { useAlertNetworks } from '@/hooks/derived/useAlertNetworks';
import { useUiStore } from '@/state/uiStore';

/** The alerts' title; where several networks publish theirs, the one shown is named under it and picks another. */
export const AlertsTitle = () => {
    const { t } = useTranslation();
    const { city, networks } = useAlertNetworks();
    const { setAlertsCity } = useUiStore(s => s.actions);
    // The list's own query, so counting downloads nothing more.
    const { alerts } = useAlerts(city);
    if (networks.length < 2) return t('alerts.title');
    return (
        <TitleMenu
            title={t('alerts.title')}
            label={t('alerts.networkLabel')}
            value={city}
            options={networks.map(value => ({ value, label: networkLabelOf(value) }))}
            onValueChange={setAlertsCity}
            note={alerts ? t('alerts.count', { count: alerts.length }) : undefined}
        />
    );
};
