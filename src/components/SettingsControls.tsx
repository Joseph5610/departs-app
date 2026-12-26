import React, { useId } from 'react';
import { cn } from '@/lib/cn';
import { Switch } from '@/components/ui/switch';
import { Item, ItemMedia, ItemContent, ItemTitle, ItemDescription, ItemActions } from '@/components/ui/item';

/** A row's title and explanation. */
export const RowText = ({ title, description, className, titleId, descriptionId }: { title: string; description?: string; className?: string; titleId?: string; descriptionId?: string }) => (
    <ItemContent className={cn("min-w-0 gap-0", className)}>
        <ItemTitle id={titleId} className="line-clamp-none w-full type-row text-foreground">{title}</ItemTitle>
        {description && <ItemDescription id={descriptionId} className="line-clamp-none type-note">{description}</ItemDescription>}
    </ItemContent>
);

interface ToggleSectionProps {
    title: string;
    /** Only where the title alone leaves the setting unclear. */
    description?: string;
    icon: React.ElementType;
    isChecked: boolean;
    onToggle: (val: boolean) => void;
    /** Revealed below the switch while it is on. */
    children?: React.ReactNode;
}

/** A row of a settings group with a switch; its children appear underneath while the switch is on. */
export const ToggleSection = ({ title, description, icon: Icon, isChecked, onToggle, children }: ToggleSectionProps) => {
    const id = useId();
    return (
        <>
            {/* The row is the switch's label, so it toggles from anywhere and stays one control. */}
            <Item render={<label />}>
                <ItemMedia variant="icon">
                    <Icon strokeWidth={1.75} />
                </ItemMedia>
                <RowText title={title} description={description} titleId={`${id}-title`} descriptionId={`${id}-description`} />
                <ItemActions>
                    <Switch
                        checked={isChecked}
                        onCheckedChange={(on) => onToggle(on)}
                        aria-labelledby={`${id}-title`}
                        aria-describedby={description ? `${id}-description` : undefined}
                    />
                </ItemActions>
            </Item>
            {isChecked && children}
        </>
    );
};
