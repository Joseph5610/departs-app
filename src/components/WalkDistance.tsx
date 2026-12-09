import { useTranslation } from 'react-i18next';
import { Footprints, MapPin } from 'lucide-react';
import { cn } from '@/lib/cn';
import { formatStopDistance } from '@/hooks/derived/useStopDistance';
import type { StopDistanceInfo } from '@/domain/stops';

/** How far a stop is, the same everywhere: "at the stop", the walk in minutes, or the distance when too far to walk. */
export const WalkDistance = ({ info, className }: { info: StopDistanceInfo; className?: string }) => {
    const { t, i18n } = useTranslation();
    const Icon = info.isReasonableWalkingDistance && !info.isAtStop ? Footprints : MapPin;
    return (
        <span className={cn("inline-flex shrink-0 items-center gap-1 whitespace-nowrap tabular-nums text-muted-foreground [&_svg]:size-3.25", className)}>
            <Icon strokeWidth={1.75} aria-hidden="true" />
            {formatStopDistance(info, t, i18n.language)}
        </span>
    );
};
