import type React from 'react';
import { Item } from '@/components/ui/item';
import { Pressable } from '@/components/Pressable';
import { RowChevron } from '@/components/Chevrons';
import { cn } from '@/lib/cn';

interface LinkRowProps {
    onClick: () => void;
    className?: string;
    children: React.ReactNode;
}

/** A grouped row leading somewhere: the whole row is the tap target, with a chevron at its end. */
export const LinkRow = ({ onClick, className, children }: LinkRowProps) => (
    <Item render={<Pressable onClick={onClick} />} className={cn('group justify-between gap-2 [--row-sep:0.875rem]', className)}>
        {children}
        <RowChevron className="shrink-0 transition-colors group-hover:text-foreground" />
    </Item>
);
