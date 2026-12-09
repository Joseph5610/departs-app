import type React from 'react';
import { RowSeparator } from '@/components/DetailPanel/DepartureBoard/RowSeparator';
import { DragHandleButton, type DragHandle } from '@/components/Sortable/DragHandleButton';
import { RemoveButton } from './RemoveButton';

interface FavoriteReorderRowProps {
    /** The line badge or platform circle that leads the row. */
    lead: React.ReactNode;
    title: string;
    subtitle?: string;
    isFirst: boolean;
    dragHandle?: DragHandle;
    onRemove: () => void;
    removeLabel: string;
}

/** A favourite in edit mode, as in an iOS list being edited: a remove button, what it is, and its drag handle on the right. */
export const FavoriteReorderRow = ({ lead, title, subtitle, isFirst, dragHandle, onRemove, removeLabel }: FavoriteReorderRowProps) => (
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
