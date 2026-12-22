import { useTranslation } from 'react-i18next';
import { cn } from '@/lib/cn';
import { TapHint } from '@/components/TapHint';

interface DistributionSegment {
    key: string;
    label: string;
    count: number;
    barClass: string;
    textClass: string;
    /** Segments like "unknown" can stay in the bar without a legend entry. */
    hideInLegend?: boolean;
}

interface DistributionBarProps {
    segments: DistributionSegment[];
    total: number;
}

/** Stacked bar of vehicle shares with a count popover per segment and a percentage legend. */
export const DistributionBar = ({ segments, total }: DistributionBarProps) => {
    const { t, i18n } = useTranslation();
    const percent = new Intl.NumberFormat(i18n.resolvedLanguage, { style: 'percent', maximumFractionDigits: 0 });

    return (
        <div className="flex flex-col gap-2">
            {/* Each segment is a 44px target around its slim bar. */}
            <div className="-my-3.75 flex h-11 w-full opacity-90">
                {segments.filter(segment => segment.count > 0).map(segment => {
                    const hint = `${segment.label}: ${segment.count} ${t('stats.vehicles')}`;
                    return (
                        <TapHint key={segment.key} label={hint} className="group h-full" style={{ width: `${(segment.count / total) * 100}%` }} hint={hint}>
                            <span className={cn("h-3.5 w-full group-first:rounded-l-full group-last:rounded-r-full", segment.barClass)} />
                        </TapHint>
                    );
                })}
            </div>
            <div className="flex flex-wrap justify-between type-note font-medium text-muted-foreground gap-x-3 gap-y-1 mt-1">
                {segments.filter(segment => !segment.hideInLegend).map(segment => (
                    <span key={segment.key} className={segment.count > 0 ? segment.textClass : undefined}>
                        {segment.label} ({percent.format(segment.count / total)})
                    </span>
                ))}
            </div>
        </div>
    );
};
