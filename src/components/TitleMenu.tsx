import { ChevronDown } from 'lucide-react';
import { Pressable } from '@/components/Pressable';
import { DropdownMenu, DropdownMenuContent, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';

interface TitleMenuOption {
    value: string;
    label: string;
    count?: number;
}

interface TitleMenuProps {
    /** What the panel is, such as "Statistics". */
    title: string;
    /** What is being picked, such as "Transport network". */
    label: string;
    value: string;
    options: TitleMenuOption[];
    onValueChange: (value: string) => void;
    /** What the panel shows of the picked one, such as its vehicle count. */
    note?: string;
}

/** A panel's title with the network it shows under it, which opens a menu of the others. */
export const TitleMenu = ({ title, label, value, options, onValueChange, note }: TitleMenuProps) => {
    const current = options.find(option => option.value === value)?.label ?? '';
    return (
        <span className="flex min-w-0 flex-col items-start">
            <span className="max-w-full truncate">{title}</span>
            <span className="flex max-w-full items-center gap-1.5 type-row group-data-peek/sheet-header:hidden">
                <DropdownMenu>
                    <DropdownMenuTrigger render={
                        <Pressable aria-label={`${label}: ${current}`} data-testid="title-menu" className="hit-target -mx-1.5 flex min-w-0 items-center gap-0.5 rounded-badge px-1.5 type-row font-semibold text-foreground">
                            <span className="truncate">{current}</span>
                            <ChevronDown size={16} strokeWidth={2.25} className="shrink-0 text-muted-foreground" aria-hidden="true" />
                        </Pressable>
                    } />
                    <DropdownMenuContent sideOffset={6} alignOffset={-2} className="w-60">
                        <DropdownMenuRadioGroup value={value} onValueChange={onValueChange}>
                            {options.map(option => (
                                <DropdownMenuRadioItem key={option.value} value={option.value} closeOnClick>
                                    <span className="min-w-0 flex-1 truncate">{option.label}</span>
                                    {option.count !== undefined && <span className="tabular-nums text-muted-foreground">{option.count}</span>}
                                </DropdownMenuRadioItem>
                            ))}
                        </DropdownMenuRadioGroup>
                    </DropdownMenuContent>
                </DropdownMenu>
                {note && <span className="shrink-0 font-normal text-muted-foreground tabular-nums">{note}</span>}
            </span>
        </span>
    );
};
