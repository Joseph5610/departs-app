import { useCallback, useEffect, useMemo, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Reorder } from 'framer-motion';
import { MapPin, Route } from 'lucide-react';
import { usePreferencesStore } from '@/state/preferencesStore';
import { useUiStore } from '@/state/uiStore';
import { useFavorites } from '@/hooks/derived/useFavorites';
import { useFavoriteDepartures } from '@/hooks/data/useFavoriteDepartures';
import { moveShown, nextDepartures, openingFavoritesTab } from '@/domain/departures';
import { DEPARTURES_CONFIG } from '@/config/transit';
import { Card } from '@/components/ui/card';
import { badgeColumnStyle } from '@/lib/lineBadge';
import { StopGlanceSection } from '@/components/StopGlance/StopGlanceSection';
import { FavoriteLineSection } from './FavoriteLineSection';
import { FavoritesSkeleton } from './FavoritesSkeleton';
import { SortableItem } from '@/components/Sortable/SortableItem';
import { StopLead } from '@/components/StopGlance/StopLead';
import type { PinnedStop } from '@/types';
import { EmptyState } from '@/components/EmptyState';
import { FavoriteReorderRow } from './FavoriteReorderRow';
import { FavoriteLinesEditor } from './FavoriteLinesEditor';
import { useUnpinStop } from '@/hooks/features/useUnpinStop';

export const FavoritesPanel = () => {
    const { t } = useTranslation();

    const { allLines: favoriteLines, allStops: favoriteStops, lines, lineGroups, stops, lineStops, isLoading: stopsLoading, pinnedStopCount, tab } = useFavorites();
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
    const nextByStop = useMemo(
        () => new Map(stops.map(pin => [pin.stop.id, nextDepartures(departuresByStop.get(pin.stop.id) ?? [], DEPARTURES_CONFIG.FAVORITE_CARD_COUNT)])),
        [stops, departuresByStop],
    );
    const stopBadgeColumn = useMemo(() => badgeColumnStyle([...nextByStop.values()].flatMap(next => next.map(dep => String(dep.line)))), [nextByStop]);
    const isLoading = stopsLoading || departuresLoading;
    const showsStops = tab === 'stops';

    // Opening on an empty tab while the other has pins shows that one instead; the pins are counted before the stops load.
    const setTab = usePreferencesStore(s => s.actions.setFavoritesTab);
    const hasPickedTab = useRef(false);
    useEffect(() => {
        if (hasPickedTab.current) return;
        hasPickedTab.current = true;
        const opening = openingFavoritesTab(tab, favoriteLines.length, pinnedStopCount);
        if (opening !== tab) setTab(opening);
    }, [tab, favoriteLines.length, pinnedStopCount, setTab]);

    if (!showsStops && favoriteLines.length === 0) {
        return <EmptyState icon={Route} tone="positive" title={t('favorites.emptyLines')} description={t('favorites.emptyLinesSub')} className="py-16" />;
    }
    // Pinned stops resolve with the stop list, so they count as pinned until it has loaded.
    if (showsStops && (pinnedStopCount === 0 || (!stopsLoading && favoriteStops.length === 0))) {
        return <EmptyState icon={MapPin} tone="positive" title={t('favorites.emptyStops')} description={t('favorites.emptyStopsSub')} className="py-16" />;
    }

    return (
        <div className="flex flex-col">
            {isLoading ? (
                <FavoritesSkeleton kind={showsStops ? 'stops' : 'lines'} cards={showsStops ? Array<number>(pinnedStopCount).fill(DEPARTURES_CONFIG.FAVORITE_CARD_COUNT) : lineGroups.map(group => group.lines.length)} />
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
                    <Card size="none" className="px-3.5 [--badge-col:2rem]">
                        <Reorder.Group as="div" axis="y" values={stops} onReorder={reorderStops} className="flex flex-col">
                            {stops.map((pin, idx) => (
                                <SortableItem key={pin.stop.id} value={pin} sortable={stops.length > 1} onMove={moveStop}>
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
                                </SortableItem>
                            ))}
                        </Reorder.Group>
                    </Card>
                ) : (
                    // Each stop is its own small board, its header above its card.
                    <div className="flex flex-col gap-5" style={stopBadgeColumn}>
                        {stops.map(pin => (
                            <StopGlanceSection
                                key={pin.stop.id}
                                stop={pin.stop}
                                next={nextByStop.get(pin.stop.id) ?? []}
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
