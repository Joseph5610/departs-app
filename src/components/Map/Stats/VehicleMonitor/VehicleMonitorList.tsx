import { createElement, useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Bus, ListFilter } from 'lucide-react';
import { Virtuoso } from 'react-virtuoso';
import { useVehicleMonitor } from '@/hooks/derived/useVehicleMonitor';
import type { VehicleCollection } from '@/types';
import { vehicleModesOf } from '@/domain/vehicles';
import { VehicleMonitorRow } from './VehicleMonitorRow';
import { getRouteTypeI18nKey } from '@/domain/routes';
import { routeTypeIcon } from '@/components/routeTypeIcons';
import { SearchField } from '@/components/SearchField';
import { EmptyState } from '@/components/EmptyState';
import { CloseIcon } from '@/components/CloseIcon';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';

interface ModeFilterProps {
    /** A mode, or `all`. */
    value: string;
    total: number;
    counts: Record<string, number>;
    onValueChange: (mode: string) => void;
}

/** The search field's filter: a menu of the modes that run, each with its vehicles. */
const ModeFilter = ({ value, total, counts, onValueChange }: ModeFilterProps) => {
    const { t } = useTranslation();
    const label = t('stats.monitor.modeFilter');
    return (
        <DropdownMenu>
            <DropdownMenuTrigger render={
                <Button variant="ghost" size="icon-sm" aria-label={label} className="shrink-0">
                    <ListFilter strokeWidth={1.75} className="size-4.5" />
                </Button>
            } />
            <DropdownMenuContent align="end" className="w-60">
                <DropdownMenuRadioGroup value={value} onValueChange={onValueChange}>
                    <DropdownMenuRadioItem value="all" closeOnClick>
                        <Bus size={14} strokeWidth={1.75} className="invisible" />
                        <span className="flex-1">{t('common.all')}</span>
                        <span className="tabular-nums text-muted-foreground">{total}</span>
                    </DropdownMenuRadioItem>
                    {vehicleModesOf(counts).map(mode => (
                        <DropdownMenuRadioItem key={mode} value={mode} closeOnClick>
                            {createElement(routeTypeIcon(mode) ?? Bus, { size: 14, strokeWidth: 1.75 })}
                            <span className="flex-1">{t(getRouteTypeI18nKey(mode))}</span>
                            <span className="tabular-nums text-muted-foreground">{counts[mode]}</span>
                        </DropdownMenuRadioItem>
                    ))}
                </DropdownMenuRadioGroup>
            </DropdownMenuContent>
        </DropdownMenu>
    );
};

interface VehicleMonitorListProps {
    vehicles: VehicleCollection | null;
    isFetching: boolean;
    /** The network the vehicles open in, unless one names its own. */
    city: string;
}

export const VehicleMonitorList = ({ vehicles, isFetching, city }: VehicleMonitorListProps) => {
    // The list scrolls with the panel around it rather than in a box of its own.
    const [scroller, setScroller] = useState<HTMLElement | null>(null);
    const listRef = useCallback((list: HTMLDivElement | null) => {
        setScroller(list?.closest<HTMLElement>('[data-slot="scroll-area-viewport"], [data-panel-scroller]') ?? null);
    }, []);
    const { t } = useTranslation();

    const [searchQuery, setSearchQuery] = useState('');
    const [modeFilter, setModeFilter] = useState<string>('all');

    const isLoading = !vehicles?.features.length && isFetching;

    const { items, totalCount, modeCounts, activeMode } = useVehicleMonitor({
        vehiclesCollection: vehicles,
        searchQuery,
        modeFilter,
        sortBy: 'line'
    });

    return (
        <div className="flex flex-col gap-2.5 pt-1 pb-2">
            <SearchField
                value={searchQuery}
                onValueChange={setSearchQuery}
                placeholder={activeMode === 'all' ? t('stats.monitor.searchPlaceholder') : undefined}
                aria-label={t('stats.monitor.searchPlaceholder')}
                clearLabel={t('search.clearFilter')}
                lead={activeMode !== 'all' && (
                    <Button variant="pill" size="chip" onClick={() => setModeFilter('all')} aria-label={`${t('search.clearFilter')}: ${t(getRouteTypeI18nKey(activeMode))}`} className="shrink-0 bg-fill-2 text-foreground">
                        {t(getRouteTypeI18nKey(activeMode))}
                        <CloseIcon className="text-muted-foreground" />
                    </Button>
                )}
                trail={<ModeFilter value={activeMode} total={totalCount} counts={modeCounts} onValueChange={setModeFilter} />}
            />

            {isLoading ? (
                <Skeleton className="h-64 rounded-surface" aria-hidden="true" />
            ) : items.length > 0 ? (
                <Card ref={listRef} size="none">
                    {scroller && (
                        <Virtuoso
                            customScrollParent={scroller}
                            data={items}
                            itemContent={(_index, item) => <VehicleMonitorRow key={item.id} item={item} city={city} />}
                        />
                    )}
                </Card>
            ) : (
                <EmptyState icon={Bus} title={t('stats.monitor.noVehiclesFound')} />
            )}
        </div>
    );
};
