import { SectionHeading } from '@/components/SectionHeading';
import { useMemo, memo } from 'react';
import { AlertTriangle, BarChart3, Hash, Navigation2, Activity } from 'lucide-react';
import { Skeleton } from '@/components/ui/skeleton';
import { useVehicles } from '@/hooks/data/useVehicles';
import { useMapVehicles } from '@/hooks/derived/useMapVehicles';
import { usePreferencesStore } from '@/state/preferencesStore';
import { Card, CardContent } from '@/components/ui/card';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { useTranslation } from 'react-i18next';
import { useCityConfig } from '@/hooks/data/useCities';
import { hasEnrichment } from '@/domain/cities';
import { aggregateCityStats, fleetAmenityRows, vehicleTypesByCount } from '@/domain/vehicles';
import { VehicleMonitorList } from './VehicleMonitor/VehicleMonitorList';
import { PunctualityCard } from './cards/PunctualityCard';
import { MostDelayedCard } from './cards/MostDelayedCard';
import { EmptyState } from '@/components/EmptyState';
import { Tabs, OptionsList, OptionsItem } from '@/components/ui/tabs';
import { LineBadge } from '@/components/LineBadge';
import type { CityStats } from '@/types';
import { StatsCard } from '@/components/Map/Stats/cards/StatsCard';
import { FactRow } from '@/components/FactRow';
import { DistributionBar } from '@/components/Map/Stats/DistributionBar';
import { getRouteTypeI18nKey } from '@/domain/routes';
import { useViewportStore } from '@/state/viewportStore';
import { navigate } from '@/lib/history';
import { paths } from '@/lib/routes';

interface BusiestLinesCardProps {
    stats: CityStats;
}

const BusiestLinesCard = ({ stats }: BusiestLinesCardProps) => {
    const { t } = useTranslation();
    const selectedCity = usePreferencesStore(s => s.selectedCity);
    const setRouteFilter = useViewportStore(s => s.actions.setRouteFilter);
    if (!stats.busiest_lines || stats.busiest_lines.length === 0) return null;

    const showOnMap = (line: string) => {
        setRouteFilter([line]);
        navigate(paths.city(selectedCity));
    };

    return (
        <StatsCard icon={Hash} title={t('stats.busiestLines')} iconClassName="text-tint-amber" flush>
            <div className="flex flex-col">
                {stats.busiest_lines.map(item => (
                    <FactRow
                        key={`${item.city ?? ''}|${item.line}`}
                        label={<LineBadge name={item.line} routeColor={item.route_color} size="row" />}
                        value={`${item.count} ${t('stats.cars')}`}
                        onClick={() => showOnMap(item.line)}
                    />
                ))}
            </div>
        </StatsCard>
    );
};

interface MovementStateCardProps {
    stats: CityStats;
}

const MovementStateCard = ({ stats }: MovementStateCardProps) => {
    const { t } = useTranslation();

    const total = stats.total_vehicles;
    if (!stats.state_distribution || total <= 0) {
        return null;
    }

    const { in_transit, at_stop, off_track, other } = stats.state_distribution;

    return (
        <StatsCard icon={Navigation2} title={t('stats.movementState')} iconClassName="text-tint-sky">
                <div className="mt-1">
                    <DistributionBar
                        total={total}
                        segments={[
                            { key: 'inTransit', label: t('stats.inTransit'), count: in_transit, barClass: 'bg-tint-sky', textClass: 'text-tint-sky' },
                            { key: 'atStop', label: t('stats.atStop'), count: at_stop, barClass: 'bg-tint-mint', textClass: 'text-tint-mint' },
                            { key: 'offTrack', label: t('stats.offTrack'), count: off_track, barClass: 'bg-tint-amber', textClass: 'text-tint-amber' },
                            { key: 'other', label: t('stats.unknownState'), count: other, barClass: 'bg-foreground/20', textClass: '', hideInLegend: true },
                        ]}
                    />
                </div>
        </StatsCard>
    );
};

interface VehicleMixCardProps {
    stats: CityStats;
    networkStats?: CityStats | null;
}

/** How many vehicles of each type run, then how many of them are low-floor or air-conditioned. */
const VehicleMixCard = ({ stats, networkStats }: VehicleMixCardProps) => {
    const { t, i18n } = useTranslation();
    const types = vehicleTypesByCount(stats.vehicle_types ?? {});
    const amenities = fleetAmenityRows(stats, networkStats);
    if (types.length === 0 && !amenities.lowFloor && !amenities.airConditioned) return null;

    const share = (count: number) => {
        if (stats.total_vehicles === 0) return '-';
        const percent = new Intl.NumberFormat(i18n.resolvedLanguage, { style: 'percent', maximumFractionDigits: 0 }).format(count / stats.total_vehicles);
        return `${count} (${percent})`;
    };

    return (
        <StatsCard icon={Activity} title={t('stats.vehicleMix')} iconClassName="text-tint-mint" flush>
            <div className="flex flex-col">
                {types.map(([type, count]) => <FactRow key={type} label={t(getRouteTypeI18nKey(type))} value={count} />)}
                {amenities.lowFloor && <FactRow label={t('stats.lowFloor')} value={share(stats.low_floor_count)} />}
                {amenities.airConditioned && <FactRow label={t('stats.airConditioned')} value={share(stats.air_conditioned_count)} />}
            </div>
        </StatsCard>
    );
};

/** One headline count: a small caps label over a big number. */
const StatTile = ({ label, value }: { label: string; value: number }) => (
    <Card size="none">
        <CardContent className="p-3.5 flex flex-col justify-center h-full">
            <SectionHeading className="mb-0.5">{label}</SectionHeading>
            <span className="type-display tabular-nums">{value}</span>
        </CardContent>
    </Card>
);

export const StatsPanel = memo(() => {
    const cityConfig = useCityConfig();
    const { t } = useTranslation();
    
    const hasCityEnrichment = hasEnrichment(cityConfig);
    
    const tab = usePreferencesStore(s => s.statsTab);
    const setTab = usePreferencesStore(s => s.actions.setStatsTab);
    const viewMode = usePreferencesStore(s => s.statsViewMode);

    const { networkVehicles, isFetching: isNetworkFetching } = useVehicles();
    const mapVehicles = useMapVehicles();
    
    const screenStats = useMemo(
        () => (mapVehicles ? aggregateCityStats(mapVehicles.features) : null),
        [mapVehicles]
    );

    const enrichedNetworkStats = useMemo(
        () => (networkVehicles?.features?.length ? aggregateCityStats(networkVehicles.features) : null),
        [networkVehicles]
    );

    if (viewMode === 'vehicles') {
        return <VehicleMonitorList />;
    }
    
    const activeStats = tab === 'screen' ? screenStats : enrichedNetworkStats;
    const isFetching = tab === 'network' && isNetworkFetching && !activeStats;
    const hasNetworkDelayData = !hasCityEnrichment || !!enrichedNetworkStats;

    return (
        <div className="flex flex-col gap-0 pt-0">
            <div className="flex items-center justify-between pb-3">
                <SectionHeading>{t('stats.scopeLabel')}</SectionHeading>

                <Tabs value={tab} onValueChange={setTab}>
                    <OptionsList aria-label={t('stats.scopeLabel')} size="sm">
                        <OptionsItem value="screen">{t('stats.onScreen')}</OptionsItem>
                        <OptionsItem value="network">{t('stats.network')}</OptionsItem>
                    </OptionsList>
                </Tabs>
            </div>

            {isFetching ? (
                <div className="flex flex-col gap-3 py-2" aria-hidden="true">
                    <div className="grid grid-cols-2 gap-3">
                        <Skeleton className="h-21 rounded-surface" />
                        <Skeleton className="h-21 rounded-surface" />
                    </div>
                    <Skeleton className="h-40 rounded-surface" />
                    <Skeleton className="h-32 rounded-surface" />
                </div>
            ) : activeStats && activeStats.total_vehicles > 0 ? (
                <div className="flex flex-col gap-3 pt-2 pb-2">
                    <div className="grid grid-cols-2 gap-3">
                        <StatTile label={t('stats.vehicles')} value={activeStats.total_vehicles} />
                        <StatTile label={t('stats.lines')} value={activeStats.total_lines} />
                    </div>

                    {!hasNetworkDelayData && tab === 'network' && (
                        <Alert variant="warning">
                            <AlertTriangle size={16} />
                            <AlertDescription className="type-note">
                                {t('stats.networkDelayNotice')}
                            </AlertDescription>
                        </Alert>
                    )}

                    {(tab === 'screen' || hasNetworkDelayData) && (
                        <>
                            <PunctualityCard stats={activeStats} />
                            <MostDelayedCard stats={activeStats} />
                        </>
                    )}

                    <MovementStateCard stats={activeStats} />
                    <VehicleMixCard stats={activeStats} networkStats={enrichedNetworkStats} />
                    <BusiestLinesCard stats={activeStats} />
                </div>
            ) : (
                <EmptyState icon={BarChart3} title={t('stats.noData')} />
            )}
        </div>
    );
});

StatsPanel.displayName = 'StatsPanel';
