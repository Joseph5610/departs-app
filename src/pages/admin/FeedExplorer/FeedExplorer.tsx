import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { usePreferencesStore } from '@/state/preferencesStore';
import { useCityConfig } from '@/hooks/data/useCities';
import { CITY_LIST, DEFAULT_CITY_SLUG } from '@/config/cities';
import type { AppError } from '@/types';
import { apiFetch } from '@/lib/apiClient';
import { Badge } from '@/components/ui/badge';
import { AdminLayout } from '@/pages/admin/AdminLayout';
import { AdminStatus, JsonBlock, RefreshButton } from '@/pages/admin/AdminParts';
import { Tabs, OptionsList, OptionsItem } from '@/components/ui/tabs';

type FeedType = 'vehicles' | 'alerts';

const countOf = (items: unknown): number => Array.isArray(items) ? items.length : items ? 1 : 0;

/** The value at `path` inside an unknown JSON value, or undefined where any step is missing. */
const field = (value: unknown, ...path: string[]): unknown =>
    path.reduce<unknown>((current, key) => (typeof current === 'object' && current !== null && key in current ? Reflect.get(current, key) : undefined), value);

/** How many vehicles or alerts a raw upstream feed carries, whatever its shape. */
const feedItemCount = (data: unknown, feedType: FeedType, isPrague: boolean): number => {
    if (!data) return 0;
    if (Array.isArray(data)) return data.length;
    if (feedType === 'alerts') {
        if (!isPrague) return 0;
        return countOf(field(data, 'incidents', 'entity') ?? field(data, 'incidents', 'rss', 'channel', 'item')) + countOf(field(data, 'exclusions', 'rss', 'channel', 'item'));
    }
    const list = field(data, 'entity') ?? field(data, 'features');
    return Array.isArray(list) ? list.length : 0;
};

export const FeedExplorer = () => {
    // Local, so browsing feeds here doesn't switch the city the map opens with.
    const [selectedCity, setSelectedCity] = useState(() => usePreferencesStore.getState().selectedCity);
    const { debugFeedLabels } = useCityConfig(selectedCity);
    const [feedType, setFeedType] = useState<FeedType>('vehicles');

    const { data, isLoading, isFetching, error, refetch } = useQuery<unknown, AppError>({
        queryKey: ['debug-feed', selectedCity, feedType],
        queryFn: () => apiFetch<unknown>(`/admin/${selectedCity}/debug-feed?type=${feedType}`),
        refetchOnWindowFocus: false,
    });

    return (
        <AdminLayout title="Feed Explorer" headerActions={<RefreshButton onRefresh={() => refetch()} isRefreshing={isFetching} />}>
            <div className="flex shrink-0 flex-wrap items-center gap-2">
                <div className="max-w-full overflow-x-auto no-scrollbar">
                    <Tabs value={selectedCity} onValueChange={setSelectedCity}>
                        <OptionsList aria-label="City" size="sm">{CITY_LIST.map(city => <OptionsItem key={city.slug} value={city.slug}>{city.name}</OptionsItem>)}</OptionsList>
                    </Tabs>
                </div>
                <Tabs value={feedType} onValueChange={setFeedType}>
                    <OptionsList aria-label="Feed" size="sm">
                        <OptionsItem value="vehicles">Vehicles</OptionsItem>
                        <OptionsItem value="alerts">Alerts</OptionsItem>
                    </OptionsList>
                </Tabs>
            </div>

            {isLoading || error ? <AdminStatus error={error} onRetry={() => refetch()} /> : typeof data === 'object' && data !== null && (
                <JsonBlock
                    key={`${selectedCity}-${feedType}`}
                    title={debugFeedLabels[feedType]}
                    data={data}
                    openDepth={4}
                    meta={<Badge variant="count">{feedItemCount(data, feedType, selectedCity === DEFAULT_CITY_SLUG)} {feedType}</Badge>}
                    className="min-h-0 flex-1"
                />
            )}
        </AdminLayout>
    );
};
