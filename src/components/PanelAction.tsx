import { Button } from '@/components/ui/button';

/** The one text action of a panel, beside its close button: "Edit", "Reset". */
export const PanelAction = (props: Omit<React.ComponentProps<typeof Button>, 'variant' | 'size' | 'className'>) => (
    <Button variant="link" size="inline" className="mr-1.5 shrink-0" {...props} />
);
