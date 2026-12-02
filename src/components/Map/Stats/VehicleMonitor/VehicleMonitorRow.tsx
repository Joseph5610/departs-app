import { memo } from 'react';
import { useTranslation } from 'react-i18next';
import { navigate } from '@/lib/history';
import { paths } from '@/lib/routes';
import { LineBadge } from '@/components/LineBadge';
import { Badge } from '@/components/ui/badge';
import { usePreferencesStore } from '@/state/preferencesStore';
import { useSelectionStore } from '@/state/selectionStore';
import { cn } from '@/lib/cn';
import { Item } from '@/components/ui/item';
import { delayMinutes, getDelayStatus } from '@/domain/delay';
import { DELAY_FILL, DELAY_TONE } from '@/config/ui';
import { vehicleDisplayNumber, type EnrichedVehicleItem } from '@/domain/vehicles';
import { RowChevron } from '@/components/Chevrons';

interface VehicleMonitorRowProps {
    item: EnrichedVehicleItem;
}

export const VehicleMonitorRow = memo(({ item }: VehicleMonitorRowProps) => {
    const { t } = useTranslation();
    const selectedCity = usePreferencesStore(s => s.selectedCity);
    const setIsFollowing = useSelectionStore(s => s.actions.setIsFollowing);

    const handleClick = () => {
        setIsFollowing(true);
        if (item.gtfsTripId) {
            navigate(paths.trip(selectedCity, item.gtfsTripId, item.vehicleId));
        }
    };

    const delaySeconds = item.delay;
    const minutes = delaySeconds !== null ? delayMinutes(delaySeconds) : 0;
    const delayStatus = delaySeconds !== null ? getDelayStatus(delaySeconds) : 'onTime';

    const displayId = item.vehicleId ? `#${vehicleDisplayNumber(item.vehicleId)}` : '—';

    return (
        <Item render={<button type="button" onClick={handleClick} />} className="group justify-between [--row-sep:0.875rem]">
            <div className="flex items-center gap-2.5 shrink-0 min-w-36">
                <LineBadge
                    name={item.line}
                    routeColor={item.routeColor}
                    size="row"
                    className="shrink-0"
                />

                <span className="type-control font-mono tracking-tight text-foreground/90 truncate max-w-28">
                    {displayId}
                </span>
            </div>

            <div className="flex items-center min-w-0 flex-1" />

            <div className="flex items-center gap-2 shrink-0">
                {delaySeconds === null ? (
                    <Badge variant="label" className="type-badge text-muted-foreground">
                        {t('map.vehicleDetails.notAvailable')}
                    </Badge>
                ) : (
                    <Badge
                        variant="label"
                        className={cn("type-badge tabular-nums", DELAY_FILL[delayStatus], DELAY_TONE[delayStatus])}
                    >
                        {delayStatus === 'late'
                            ? `+${t('map.departures.minutes', { count: minutes })}`
                            : delayStatus === 'early'
                                ? `-${t('map.departures.minutes', { count: minutes })}`
                                : t('stats.onTime')}
                    </Badge>
                )}

                <RowChevron className="transition-colors group-hover:text-foreground" />
            </div>
        </Item>
    );
});

VehicleMonitorRow.displayName = 'VehicleMonitorRow';
