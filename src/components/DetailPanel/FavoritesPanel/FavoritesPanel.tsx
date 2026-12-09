import { cn } from '@/lib/cn';
import { useCallback, useEffect, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { Reorder } from 'framer-motion';
import { Star } from 'lucide-react';
import { usePreferencesStore } from '@/state/preferencesStore';
import { useUiStore } from '@/state/uiStore';
import { useFavorites } from '@/hooks/derived/useFavorites';
import { useFavoriteDepartures } from '@/hooks/data/useFavoriteDepartures';
import { moveShown, nextDepartures } from '@/domain/departures';
import { DEPARTURES_CONFIG } from '@/config/transit';
import { Card } from '@/components/ui/card';
import { badgeColumnStyle } from '@/lib/lineBadge';
import { FavoriteStopSection } from './FavoriteStopSection';
import { FavoriteLineSection } from './FavoriteLineSection';
import { FavoritesSkeleton } from './FavoritesSkeleton';
import { SortableFavorite } from './SortableFavorite';
import { StopLead } from './StopLead';
import type { PinnedStop } from '@/types';
import { EmptyState } from '@/components/EmptyState';
import { FavoriteReorderRow } from './FavoriteReorderRow';
import { FavoriteLinesEditor } from './FavoriteLinesEditor';
import { useUnpinStop } from '@/hooks/features/useUnpinStop';

export const FavoritesPanel = () => {
    const { t } = useTranslation();

    const { allLines: favoriteLines, allStops: favoriteStops, lines, lineGroups, stops, lineStops, isLoading: stopsLoading, pinnedStopCount, hasTabs, tab } = useFavorites();
    const { reorderFavoriteStops } = usePreferencesStore(s => s.actions);
    const unpinStop = useUnpinStop();

    const stopIds = useMemo(() => {
        const ids = new Set(favoriteStops.map(pin => pin.stop.id));
        for (const fav of favoriteLines) ids.add(fav.stopId);
        return [...ids];
    }, [favoriteStops, favoriteLines]);

    const { departuresByStop, isLoading: departuresLoading, isError } = useFavoriteDepartures(stopIds);

    const reorderStops = useCallback(
        (pinned: PinnedStop[]) => reorderFavoriteStops(pinned.map(p => p.pin)),
        [reorderFavoriteStops]
    );
    const moveStop = useCallback(
        (pin: PinnedStop, delta: number) => reorderStops([...moveShown(favoriteStops, pin, delta)]),
        [favoriteStops, reorderStops]
    );

    const isReordering = useUiStore(s => s.isReorderingFavorites);
    const setIsReordering = useUiStore(s => s.actions.setIsReorderingFavorites);
    useEffect(() => () => setIsReordering(false), [setIsReordering]);
    const hasShown = lines.length > 0 || stops.length > 0;
    useEffect(() => { if (!hasShown) setIsReordering(false); }, [hasShown, setIsReordering]);
    // Each list shares one badge column, as wide as its widest badge, like the rows of a board.
    const lineBadgeColumn = useMemo(() => badgeColumnStyle(lines.map(fav => fav.line)), [lines]);
    const stopBadgeColumn = useMemo(() => badgeColumnStyle(stops.flatMap(pin =>
        nextDepartures(departuresByStop.get(pin.stop.id) ?? [], DEPARTURES_CONFIG.FAVORITE_CARD_COUNT).map(dep => String(dep.line))
    )), [stops, departuresByStop]);
    const isLoading = stopsLoading || departuresLoading;
    const showsStops = hasTabs ? tab === 'stops' : favoriteLines.length === 0;

    // Pinned stops resolve with the stop list, so they count as pinned until it has loaded.
    if (favoriteLines.length === 0 && (pinnedStopCount === 0 || (!isLoading && favoriteStops.length === 0))) {
        return (
            <EmptyState icon={Star} tone="positive" title={t('favorites.empty')} description={t('favorites.emptySub')} className="py-16" />
        );
    }

    return (
        <div className="flex flex-col">
            {isLoading ? (
                <FavoritesSkeleton kind={showsStops ? 'stops' : 'lines'} cards={showsStops ? Array<number>(hasTabs ? stops.length : pinnedStopCount).fill(2) : lineGroups.map(group => group.lines.length)} />
            ) : (
                <>
                {lines.length > 0 && (isReordering ? (
                    <FavoriteLinesEditor groups={lineGroups} stops={lineStops} badgeColumn={lineBadgeColumn} />
                ) : (
                    // Pinned lines gather under their stop, each stop a small board like a pinned stop's.
                    <div className="flex flex-col gap-5" style={lineBadgeColumn}>
                        {lineGroups.map(group => (
                            <FavoriteLineSection
                                key={group.stopId}
                                lines={group.lines}
                                stop={lineStops.get(group.stopId)}
                                departures={departuresByStop.get(group.stopId) ?? []}
                            />
                        ))}
                    </div>
                ))}
                {stops.length > 0 && (isReordering ? (
                    // One lead column wide enough for a platform code, so the stops' names line up.
                    <Card size="none" className={cn("px-3.5 [--badge-col:2rem]", lines.length > 0 && "mt-3")}>
                        <Reorder.Group as="div" axis="y" values={stops} onReorder={reorderStops} className="flex flex-col">
                            {stops.map((pin, idx) => (
                                <SortableFavorite key={pin.stop.id} value={pin} sortable={stops.length > 1} onMove={moveStop}>
                                    {(handle) => (
                                        <FavoriteReorderRow
                                            lead={<StopLead stop={pin.stop} />}
                                            title={pin.stop.name}
                                            isFirst={idx === 0}
                                            dragHandle={handle}
                                            onRemove={() => unpinStop(pin.pins, pin.stop.name)}
                                            removeLabel={t('favorites.unpinStop', { stop: pin.stop.name })}
                                        />
                                    )}
                                </SortableFavorite>
                            ))}
                        </Reorder.Group>
                    </Card>
                ) : (
                    // Each stop is its own small board, its header above its card.
                    <div className={cn("flex flex-col gap-5", lines.length > 0 && "mt-5")} style={stopBadgeColumn}>
                        {stops.map(pin => (
                            <FavoriteStopSection
                                key={pin.stop.id}
                                stop={pin.stop}
                                departures={departuresByStop.get(pin.stop.id) ?? []}
                                isError={isError}
                            />
                        ))}
                    </div>
                ))}
                </>
            )}
        </div>
    );
};
