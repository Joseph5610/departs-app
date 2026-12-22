import { memo } from 'react';
import { cn } from '@/lib/cn';
import { useStopDepartures } from '@/hooks/derived/useStopDepartures';
import { RequestStopMark } from '@/components/RequestStopMark';

interface StopTitleProps {
    title: string | undefined;
}

/** Two lines at most, and one in the folded sheet, whose capsule has a fixed height. */
const CLAMP = 'line-clamp-2 group-data-peek/sheet-header:line-clamp-1';

export const StopTitle = memo(({ title }: StopTitleProps) => {
    const { hasRequestStop } = useStopDepartures();

    if (!hasRequestStop) return <span className={CLAMP}>{title}</span>;

    return (
        <span className="flex min-w-0 items-center gap-2">
            <span className={cn(CLAMP, "min-w-0")}>{title}</span>
            <RequestStopMark size={18} />
        </span>
    );
});
