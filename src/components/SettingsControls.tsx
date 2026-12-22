import { SectionHeading } from '@/components/SectionHeading';
import React, { useId } from 'react';
import { cn } from '@/lib/cn';
import { useTranslation } from 'react-i18next';
import { toggled } from '@/lib/strings';
import { FilterChip } from '@/components/FilterChip';
import { Switch } from '@/components/ui/switch';
import { Item, ItemMedia, ItemContent, ItemTitle, ItemDescription, ItemActions } from '@/components/ui/item';

/** A row's title and explanation. */
export const RowText = ({ title, description, className, titleId, descriptionId }: { title: string; description?: string; className?: string; titleId?: string; descriptionId?: string }) => (
    <ItemContent className={cn("min-w-0 gap-0", className)}>
        <ItemTitle id={titleId} className="line-clamp-none w-full type-row text-foreground">{title}</ItemTitle>
        {description && <ItemDescription id={descriptionId} className="line-clamp-none type-note">{description}</ItemDescription>}
    </ItemContent>
);

interface ChoiceFilterProps {
    title: string;
    options: readonly { id: string; label: string; icon?: React.ElementType; dotColor?: string; testId?: string }[];
    /** The chosen options; none chosen shows everything. */
    selected: string[];
    onChange: (selected: string[]) => void;
}

/** A row's nested filter: a small heading over "All" and a chip per option, each toggling on its own. */
export const ChoiceFilter = ({ title, options, selected, onChange }: ChoiceFilterProps) => {
    const { t } = useTranslation();
    return (
        <div className="flex flex-col gap-2">
            <SectionHeading className="min-h-4.5">{title}</SectionHeading>
            <div className="flex flex-wrap gap-x-1.5 gap-y-2">
                <FilterChip label={t('common.all')} isActive={selected.length === 0} onClick={() => onChange([])} />
                {options.map(({ id, label, icon, dotColor, testId }) => (
                    <FilterChip key={id} label={label} icon={icon} dotColor={dotColor} testId={testId} isActive={selected.includes(id)} onClick={() => onChange(toggled(selected, id))} />
                ))}
            </div>
        </div>
    );
};

/** What a row reveals while its switch is on, aligned to the row's text. */
export const RowDetails = ({ children }: { children: React.ReactNode }) => (
    <div className="row-separator flex flex-col gap-3.5 py-2.5 pr-3.5 pl-11.5 motion-safe:animate-in motion-safe:fade-in">{children}</div>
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
