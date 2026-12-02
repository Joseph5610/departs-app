import { Button } from '@/components/ui/button';
import { ButtonTooltip } from '@/components/ButtonTooltip';
import { cn } from '@/lib/cn';

/** The size of one control in a pill: in the desktop corner (the `icon` button size), and above the phone's sheet. */
const MAP_CONTROL_SIZE = { corner: 'h-11 w-11', sheet: 'size-12' } as const;

export interface MapControlButtonProps {
    /** `sheet` rides above the phone's sheet, sized for touch; `corner` floats by the desktop map. */
    placement?: 'corner' | 'sheet';
    children: React.ReactNode;
    onClick: (e: React.MouseEvent) => void;
    title: string;
    testId?: string;
    disabled?: boolean;
}

/** One button of a map control pill, with its tooltip. */
export const MapControlButton = ({ children, onClick, title, testId, placement = 'corner', disabled = false }: MapControlButtonProps) => (
    <ButtonTooltip label={title} side="left" sideOffset={8}>
        <Button
            variant="ghost"
            size="icon"
            onClick={onClick}
            disabled={disabled}
            aria-label={title}
            className={cn("relative shrink-0 rounded-none", placement === 'sheet' && cn(MAP_CONTROL_SIZE.sheet, "text-foreground [&>svg]:size-5.25 [&>svg]:stroke-[1.75]"))}
            data-testid={testId}
        >
            {children}
        </Button>
    </ButtonTooltip>
);

interface MapControlValueProps {
    /** `sheet` rides above the phone's sheet, sized for touch; `corner` floats by the desktop map. */
    placement?: 'corner' | 'sheet';
    children: React.ReactNode;
    testId?: string;
}

/** A value shown between the buttons of a control pill (the floor), sized like them; announced when it changes. */
export const MapControlValue = ({ placement = 'corner', children, testId }: MapControlValueProps) => (
    <span
        aria-live="polite"
        data-testid={testId}
        className={cn('grid place-items-center type-control tabular-nums text-foreground', MAP_CONTROL_SIZE[placement])}
    >
        {children}
    </span>
);
