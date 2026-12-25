import type React from 'react';
import { Reorder } from 'framer-motion';
import { usePreferencesStore } from '@/state/preferencesStore';
import { usePinLine } from '@/hooks/features/usePinLine';
import { lineGroupsInOrder, moveShown } from '@/domain/departures';
import { lineColorAt } from '@/domain/stops';
import { Card } from '@/components/ui/card';
import { LineBadge } from '@/components/LineBadge';
import { DragHandleButton, type DragHandle } from '@/components/Sortable/DragHandleButton';
import { FavoriteReorderRow } from './FavoriteReorderRow';
import { SortableItem } from '@/components/Sortable/SortableItem';
import { StopGlanceHeader } from '@/components/StopGlance/StopGlanceHeader';
import type { BoardStop, FavoriteLine } from '@/types';

type LineGroup = { stopId: string; lines: FavoriteLine[] };

/** A pinned line's row in edit mode; removing it offers an undo, as unpinning from a board does. */
const LineReorderRow = ({ favorite, stop, isFirst, dragHandle }: { favorite: FavoriteLine; stop: BoardStop | undefined; isFirst: boolean; dragHandle?: DragHandle }) => {
    const pin = usePinLine(favorite.city, favorite.stopId, favorite.line, favorite.headsign);
    return (
        <FavoriteReorderRow
            lead={<LineBadge name={favorite.line} routeColor={lineColorAt(stop, favorite.line)} size="lg" />}
            title={favorite.headsign}
            isFirst={isFirst}
            dragHandle={dragHandle}
            onRemove={pin.toggle}
            removeLabel={pin.label}
        />
    );
};

interface FavoriteLinesEditorProps {
    groups: LineGroup[];
    stops: ReadonlyMap<string, BoardStop>;
    badgeColumn: React.CSSProperties;
}

/**
 * Pinned lines in edit mode, grouped by stop as the list shows them: a stop's handle moves its whole group,
 * a line's handle moves it within its stop, and every change stores the lines stop by stop.
 */
export const FavoriteLinesEditor = ({ groups, stops, badgeColumn }: FavoriteLinesEditorProps) => {
    const reorderFavoriteLines = usePreferencesStore(s => s.actions.reorderFavoriteLines);
    const stopIds = groups.map(group => group.stopId);

    const reorderStops = (ids: string[]) => reorderFavoriteLines(lineGroupsInOrder(groups, ids));
    const moveStop = (stopId: string, delta: number) => reorderStops([...moveShown(stopIds, stopId, delta)]);
    const reorderLines = (stopId: string, lines: readonly FavoriteLine[]) => reorderFavoriteLines(lineGroupsInOrder(groups, stopIds, { stopId, lines }));

    return (
        // Stop ids, not the groups, are the reorder values: groups are rebuilt on every change and would lose the drag.
        <Reorder.Group as="div" axis="y" values={stopIds} onReorder={reorderStops} className="flex flex-col gap-5" style={badgeColumn}>
            {groups.map(group => {
                const stop = stops.get(group.stopId);
                return (
                    <SortableItem key={group.stopId} value={group.stopId} sortable={groups.length > 1} onMove={moveStop}>
                        {(handle) => (
                            <section className="flex flex-col gap-2">
                                <StopGlanceHeader
                                    stop={stop}
                                    withDistance={false}
                                    // Inset by the card's padding, so the stop's handle lines up with its lines' handles.
                                    trailing={handle && <span className="mr-3.5 flex"><DragHandleButton handle={handle} /></span>}
                                />
                                <Card size="none" className="px-3.5">
                                    <Reorder.Group as="div" axis="y" values={group.lines} onReorder={lines => reorderLines(group.stopId, lines)} className="flex flex-col">
                                        {group.lines.map((fav, idx) => (
                                            <SortableItem
                                                key={`${fav.line}|${fav.headsign}`}
                                                value={fav}
                                                sortable={group.lines.length > 1}
                                                onMove={(moved, delta) => reorderLines(group.stopId, moveShown(group.lines, moved, delta))}
                                            >
                                                {(lineHandle) => <LineReorderRow favorite={fav} stop={stop} isFirst={idx === 0} dragHandle={lineHandle} />}
                                            </SortableItem>
                                        ))}
                                    </Reorder.Group>
                                </Card>
                            </section>
                        )}
                    </SortableItem>
                );
            })}
        </Reorder.Group>
    );
};
