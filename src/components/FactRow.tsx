import type React from 'react';
import { Item } from '@/components/ui/item';
import { RowChevron } from '@/components/Chevrons';
import { Pressable } from '@/components/Pressable';

interface FactRowProps {
    label: React.ReactNode;
    value: React.ReactNode;
    /** Makes the row a button leading somewhere, with a chevron after its value. */
    onClick?: () => void;
}

/** One fact in a grouped card: what it is on the left, its value on the right (stats, opening hours). */
export const FactRow = ({ label, value, onClick }: FactRowProps) => (
    <Item
        render={onClick ? <Pressable onClick={onClick} /> : undefined}
        className="group justify-between gap-3 [--row-sep:0.875rem]"
    >
        <span className="flex min-w-0 items-center truncate type-row text-muted-foreground">{label}</span>
        <span className="flex min-w-0 items-center gap-2">
            <span className="min-w-0 truncate type-headsign tabular-nums text-foreground">{value}</span>
            {onClick && <RowChevron className="transition-colors group-hover:text-foreground" />}
        </span>
    </Item>
);
