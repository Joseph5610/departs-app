import type React from 'react';
import { Item } from '@/components/ui/item';
import { LinkRow } from '@/components/LinkRow';

interface FactRowProps {
    label: React.ReactNode;
    value: React.ReactNode;
    /** Makes the row lead somewhere (`LinkRow`). */
    onClick?: () => void;
}

/** One fact in a grouped card: what it is on the left, its value on the right (stats, opening hours). */
export const FactRow = ({ label, value, onClick }: FactRowProps) => {
    const content = (
        <>
            <span className="flex min-w-0 items-center truncate type-row text-muted-foreground">{label}</span>
            <span className="ml-auto min-w-0 truncate type-headsign tabular-nums text-foreground">{value}</span>
        </>
    );
    return onClick
        ? <LinkRow onClick={onClick}>{content}</LinkRow>
        : <Item className="justify-between gap-3 [--row-sep:0.875rem]">{content}</Item>;
};
