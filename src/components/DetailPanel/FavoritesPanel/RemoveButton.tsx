import { CircleMinus } from 'lucide-react';
import { Button } from '@/components/ui/button';

/** Removes a favourite in edit mode, the red minus that leads an iOS list row being edited. */
export const RemoveButton = ({ onRemove, label }: { onRemove: () => void; label: string }) => (
    <Button
        variant="ghost"
        size="icon-xs"
        onClick={onRemove}
        aria-label={label}
        data-testid="favorite-remove"
        className="-ml-1.5 shrink-0 text-destructive hover:text-destructive focus-visible:ring-2 focus-visible:ring-primary/50"
    >
        <CircleMinus size={20} strokeWidth={1.75} />
    </Button>
);
