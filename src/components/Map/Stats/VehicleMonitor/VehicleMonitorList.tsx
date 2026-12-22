import { useCallback, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Bus } from 'lucide-react';
import { Virtuoso } from 'react-virtuoso';
import { useVehicles } from '@/hooks/data/useVehicles';
import { useVehicleMonitor } from '@/hooks/derived/useVehicleMonitor';
import type { SearchField as VehicleSearchField } from '@/domain/vehicles';
import { VehicleMonitorRow } from './VehicleMonitorRow';
import { FilterChip } from '@/components/FilterChip';
import { useCityConfig } from '@/hooks/data/useCities';
import { routeTypeRank } from '@/domain/routes';
import { routeTypeIcon } from '@/components/routeTypeIcons';
import { SearchField } from '@/components/SearchField';
import { EmptyState } from '@/components/EmptyState';
import { ChipStrip } from '@/components/ChipStrip';
import { Tabs, OptionsList, OptionsItem } from '@/components/ui/tabs';
import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';


export const VehicleMonitorList = () => {
    // The list scrolls with the panel around it rather than in a box of its own.
    const [scroller, setScroller] = useState<HTMLElement | null>(null);
    const listRef = useCallback((list: HTMLDivElement | null) => {
        setScroller(list?.closest<HTMLElement>('[data-slot="scroll-area-viewport"], [data-panel-scroller]') ?? null);
    }, []);
    const { t } = useTranslation();
    const cityConfig = useCityConfig();
    const allowedVehicleTypes = useMemo(
        () => [...(cityConfig.filters?.vehicles ?? [])].sort((a, b) => routeTypeRank(a) - routeTypeRank(b)),
        [cityConfig.filters?.vehicles],
    );

    const [searchQuery, setSearchQuery] = useState('');
    const [searchField, setSearchField] = useState<VehicleSearchField>('line');
    const [modeFilter, setModeFilter] = useState<string>('all');

    const { networkVehicles: activeCollection, isFetching: isNetworkFetching } = useVehicles();

    const isLoading = (!activeCollection?.features || activeCollection.features.length === 0) && isNetworkFetching;

    const { items, totalCount, modeCounts } = useVehicleMonitor({
        vehiclesCollection: activeCollection,
        searchQuery,
        searchField,
        modeFilter,
        sortBy: 'line'
    });

    return (
        <div className="flex flex-col gap-2.5 pt-1 pb-2">
            <SearchField
                value={searchQuery}
                onValueChange={setSearchQuery}
                placeholder={searchField === 'vehicle' ? t('stats.monitor.searchByVehicle') : t('stats.monitor.searchByLine')}
                aria-label={searchField === 'vehicle' ? t('stats.monitor.searchByVehicle') : t('stats.monitor.searchByLine')}
                clearLabel={t('search.clearFilter')}
                lead={
                    <Tabs value={searchField} onValueChange={setSearchField}>
                        <OptionsList aria-label={t('stats.monitor.fieldLabel')} size="sm">
                            <OptionsItem value="line">{t('stats.monitor.fieldLine')}</OptionsItem>
                            <OptionsItem value="vehicle">{t('stats.monitor.fieldVehicle')}</OptionsItem>
                        </OptionsList>
                    </Tabs>
                }
            />

            <ChipStrip>
                <FilterChip label={t('common.all')} count={totalCount} isActive={modeFilter === 'all'} onClick={() => setModeFilter('all')} />
                {allowedVehicleTypes.map(slug => {
                    const count = modeCounts[slug] ?? 0;
                    const Icon = routeTypeIcon(slug);
                    if (count === 0 || !Icon) return null;
                    const isActive = modeFilter === slug;
                    return (
                        <FilterChip
                            key={slug}
                            icon={Icon}
                            label={t(`settings.vehicleTypes.${slug}`)}
                            count={count}
                            isActive={isActive}
                            onClick={() => setModeFilter(isActive ? 'all' : slug)}
                        />
                    );
                })}
            </ChipStrip>

            <div className="flex items-center justify-between type-note text-muted-foreground px-0.5">
                <span>
                    {t('stats.monitor.showingCount', { count: items.length, total: totalCount })}
                </span>
            </div>

            {isLoading ? (
                <Skeleton className="h-64 rounded-surface" aria-hidden="true" />
            ) : items.length > 0 ? (
                <Card ref={listRef} size="none">
                    {scroller && (
                        <Virtuoso
                            customScrollParent={scroller}
                            data={items}
                            itemContent={(_index, item) => <VehicleMonitorRow key={item.id} item={item} />}
                        />
                    )}
                </Card>
            ) : (
                <EmptyState icon={Bus} title={t('stats.monitor.noVehiclesFound')} />
            )}
        </div>
    );
};
