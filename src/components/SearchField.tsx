import { useId } from 'react';
import { Search as SearchIcon } from 'lucide-react';
import { cn } from '@/lib/cn';
import { Button } from '@/components/ui/button';
import { CloseIcon } from '@/components/CloseIcon';
import { Input } from '@/components/ui/input';

interface SearchFieldProps extends Omit<React.ComponentProps<'input'>, 'value' | 'onChange' | 'className'> {
    value: string;
    onValueChange: (value: string) => void;
    /** The clear button's label; it shows while there is text. */
    clearLabel: string;
    /** Replaces clearing the text, e.g. to refocus the field too. */
    onClear?: () => void;
    /** A control between the icon and the text, such as what the search looks in. */
    lead?: React.ReactNode;
    /** A control at the field's end, such as a filter of what it searches. */
    trail?: React.ReactNode;
    className?: string;
}

/** The app's one search field in a sheet or panel: icon, text and a clear button in a 44px capsule. */
export const SearchField = ({ value, onValueChange, clearLabel, onClear, lead, trail, className, ref, ...input }: SearchFieldProps) => {
    const id = useId();
    return (
        // Named by `htmlFor`: a label without it presses the first control in it, which `lead` can be.
        <label htmlFor={id} className={cn("flex h-11 min-w-0 items-center gap-2.25 rounded-full bg-field pr-1 pl-3.5", className)}>
            <SearchIcon size={18} strokeWidth={1.75} className="shrink-0 text-muted-foreground" />
            {lead}
            <Input
                variant="bare"
                id={id}
                ref={ref}
                type="search"
                autoComplete="off"
                autoCorrect="off"
                spellCheck={false}
                value={value}
                onChange={(e) => onValueChange(e.target.value)}
                {...input}
            />
            {value && (
                <Button type="button" variant="ghost" size="icon-sm" className="shrink-0 text-muted-foreground" onClick={onClear ?? (() => onValueChange(''))} aria-label={clearLabel}>
                    <CloseIcon large />
                </Button>
            )}
            {trail}
        </label>
    );
};
