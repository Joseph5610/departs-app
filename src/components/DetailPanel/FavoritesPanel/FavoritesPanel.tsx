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
import { LineBadge } from '@/components/LineBadge';
import { badgeColumnStyle } from '@/lib/lineBadge';
import { lineColorAt } from '@/domain/stops';
import { FavoriteStopSection } from './FavoriteStopSection';
import { FavoriteLineSection } from './FavoriteLineSection';
import { FavoritesSkeleton } from './FavoritesSkeleton';
import { SortableFavorite } from './SortableFavorite';
import { StopLead } from './StopLead';
import type { TFunction } from 'i18next';
import type { BoardStop, FavoriteLine, PinnedStop } from '@/types';
import { EmptyState } from '@/components/EmptyState';
import type React from 'react';
import { RowSeparator } from '@/components/DetailPanel/DepartureBoard/RowSeparator';
import { DragHandleButton, type FavoriteDragHandle } from './DragHandleButton';
import { RemoveButton } from './RemoveButton';
import { usePinLine } from '@/hooks/features/usePinLine';
import { useUnpinStop } from '@/hooks/features/useUnpinStop';

interface FavoriteReorderRowProps {
    /** The line badge or platform circle that leads the row. */
    lead: React.ReactNode;
    title: string;
    subtitle?: string;
    isFirst: boolean;
    dragHandle?: FavoriteDragHandle;
    onRemove: () => void;
    removeLabel: string;
}

/** A favourite in edit mode, as in an iOS list being edited: a remove button, what it is, and its drag handle on the right. */
const FavoriteReorderRow = ({ lead, title, subtitle, isFirst, dragHandle, onRemove, removeLabel }: FavoriteReorderRowProps) => (
    <>
    {!isFirst && <RowSeparator />}
    <div className="flex items-center gap-3 py-2.5">
        <RemoveButton onRemove={onRemove} label={removeLabel} />
        <span className="flex w-(--badge-col) shrink-0">{lead}</span>
        <span className="flex min-w-0 flex-1 flex-col">
            <span className="truncate type-headsign text-foreground" data-testid="favorite-reorder-title">{title}</span>
            {subtitle && <span className="truncate type-note text-muted-foreground">{subtitle}</span>}
        </span>
        {dragHandle && <DragHandleButton handle={dragHandle} />}
    </div>
    </>
);

/** A pinned line's row in edit mode; removing it offers an undo, as unpinning from a board does. */
const LineReorderRow = ({ favorite, stop, isFirst, dragHandle }: { favorite: FavoriteLine; stop: BoardStop | undefined; isFirst: boolean; dragHandle?: FavoriteDragHandle }) => {
    const { t } = useTranslation();
    const pin = usePinLine(favorite.stopId, favorite.line, favorite.headsign);
    return (
        <FavoriteReorderRow
            lead={<LineBadge name={favorite.line} routeColor={lineColorAt(stop, favorite.line)} size="lg" />}
            title={favorite.headsign}
            subtitle={stopName(stop, t)}
            isFirst={isFirst}
            dragHandle={dragHandle}
            onRemove={pin.toggle}
            removeLabel={pin.label}
        />
    );
};

export const FavoritesPanel = () => {
    const { t } = useTranslation();

    const { allLines: favoriteLines, allStops: favoriteStops, lines, lineGroups, stops, lineStops, isLoading: stopsLoading, pinnedStopCount, hasTabs, tab } = useFavorites();
    const { reorderFavoriteLines, reorderFavoriteStops } = usePreferencesStore(s => s.actions);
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
    const moveLine = useCallback(
        (fav: FavoriteLine, delta: number) => reorderFavoriteLines([...moveShown(favoriteLines, fav, delta)]),
        [favoriteLines, reorderFavoriteLines]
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
                    <Card size="none" className="px-3.5" style={lineBadgeColumn}>
                        <Reorder.Group as="div" axis="y" values={lines} onReorder={reorderFavoriteLines} className="flex flex-col">
                            {lines.map((fav, idx) => (
                                <SortableFavorite key={`${fav.stopId}|${fav.line}|${fav.headsign}`} value={fav} sortable={lines.length > 1} onMove={moveLine}>
                                    {(handle) => <LineReorderRow favorite={fav} stop={lineStops.get(fav.stopId)} isFirst={idx === 0} dragHandle={handle} />}
                                </SortableFavorite>
                            ))}
                        </Reorder.Group>
                    </Card>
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

/** "From <stop>" for a pinned line, when its stop is known. */
const stopName = (stop: BoardStop | undefined, t: TFunction): string | undefined =>
    stop ? t('favorites.fromStop', { stop: stop.name }) : undefined;
