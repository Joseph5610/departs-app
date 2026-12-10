import type React from 'react';
import { useState } from 'react';
import { Reorder, useDragControls } from 'framer-motion';
import { cn } from '@/lib/cn';
import type { DragHandle } from './DragHandleButton';

interface SortableItemProps<T> {
    value: T;
    /** False leaves the item without a drag handle, as when it is the only one. */
    sortable: boolean;
    /** Moves the item `delta` places, for the handle's arrow keys. */
    onMove: (value: T, delta: number) => void;
    children: (handle: DragHandle | undefined) => React.ReactNode;
}

/** One item of a reorderable list, dragged only by its handle so rows stay tappable and the sheet scrollable. */
export function SortableItem<T>({ value, sortable, onMove, children }: SortableItemProps<T>) {
    const controls = useDragControls();
    const [isDragging, setIsDragging] = useState(false);
    const handle: DragHandle | undefined = sortable
        ? { start: (e) => controls.start(e), move: (delta) => onMove(value, delta) }
        : undefined;

    return (
        <Reorder.Item
            as="div"
            value={value}
            dragListener={false}
            dragControls={controls}
            // Position only: a size animation would stretch the text when a row changes height.
            layout="position"
            // Rows sit on a translucent card, so the dragged one gets a solid surface to cover those it passes.
            className={cn("relative", isDragging && "rounded-nested bg-popover shadow-lg")}
            whileDrag={{ zIndex: 10 }}
            onDragStart={() => setIsDragging(true)}
            onDragEnd={() => setIsDragging(false)}
        >
            <div className="animate-in fade-in slide-in-from-bottom-1 duration-200">
                {children(handle)}
            </div>
        </Reorder.Item>
    );
}
