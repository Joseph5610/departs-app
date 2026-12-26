import { useQueries } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { TitleMenu } from '@/components/TitleMenu';
import { networkLabelOf } from '@/domain/cities';
import type { VehicleCollection } from '@/types';
import { networkVehiclesReaderOptions } from '@/hooks/data/useVehicles';
import { useScreenVehicles } from '@/hooks/derived/useScreenVehicles';
import { useStatsScope } from '@/hooks/derived/useStatsScope';
import { usePreferencesStore } from '@/state/preferencesStore';
import { useUiStore } from '@/state/uiStore';

const ON_SCREEN = 'screen';

/** A network's vehicles; unknown while they load or its source is down, never zero. */
const fleetSize = ({ data, isPlaceholderData }: { data?: VehicleCollection | null; isPlaceholderData: boolean }): number | undefined =>
    isPlaceholderData || data?.status === 'upstream_offline' ? undefined : data?.features.length;

/** The statistics' title and the vehicles they count: on screen or a whole network's, and how many there are. */
export const StatsTitle = () => {
    const { t } = useTranslation();
    const { isOnScreen, network, networks } = useStatsScope();
    const setTab = usePreferencesStore(s => s.actions.setStatsTab);
    const { setStatsNetwork } = useUiStore(s => s.actions);
    const screenVehicles = useScreenVehicles();
    const fleets = useQueries({ queries: networks.map(city => networkVehiclesReaderOptions(city)) });

    const options = [
        { value: ON_SCREEN, label: t('stats.onScreen'), count: screenVehicles?.features.length ?? 0 },
        ...networks.map((city, i) => ({ value: city, label: networkLabelOf(city), count: fleetSize(fleets[i]) })),
    ];
    const value = isOnScreen ? ON_SCREEN : network;
    const count = options.find(option => option.value === value)?.count;

    const pick = (scope: string) => {
        if (scope !== ON_SCREEN) setStatsNetwork(scope);
        setTab(scope === ON_SCREEN ? 'screen' : 'network');
    };

    return <TitleMenu title={t('stats.title')} label={t('stats.scopeLabel')} value={value} options={options} onValueChange={pick} note={count === undefined ? undefined : t('stats.vehicleCount', { count })} />;
};
