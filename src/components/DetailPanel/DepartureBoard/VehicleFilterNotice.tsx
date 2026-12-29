import { useTranslation } from 'react-i18next';
import { ListFilter } from 'lucide-react';
import { usePreferencesStore } from '@/state/preferencesStore';
import { Alert, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';

interface VehicleFilterNoticeProps {
    byAirConditioning: boolean;
    byAccessibility: boolean;
}

/** Names the persisted vehicle filters that apply to the board, even when every departure passes them, with a way to lift them. */
export const VehicleFilterNotice = ({ byAirConditioning, byAccessibility }: VehicleFilterNoticeProps) => {
    const { t } = useTranslation();
    const { clearVehicleFilters } = usePreferencesStore(s => s.actions);

    if (!byAirConditioning && !byAccessibility) return null;

    const filters = [
        ...(byAirConditioning ? [t('map.departures.vehicleFilterAc')] : []),
        ...(byAccessibility ? [t('map.departures.vehicleFilterAccessible')] : []),
    ].join(', ');

    return (
        <Alert variant="info" align="center" data-testid="vehicle-filter-notice">
            <ListFilter className="h-4 w-4 shrink-0" />
            <div className="flex min-w-0 items-center gap-2">
                <AlertTitle className="min-w-0 flex-1">
                    {t('map.departures.vehicleFilterNotice', { filters })}
                </AlertTitle>
                <Button variant="link" size="inline" className="shrink-0" onClick={clearVehicleFilters}>
                    {t('map.departures.vehicleFilterShowAll')}
                </Button>
            </div>
        </Alert>
    );
};
