import { useTranslation } from 'react-i18next';
import type { StopZones } from '@/domain/vehicles';

/** The names of the open trip's network and of the other one, where both have zones on the trip. */
export interface ZoneNetworks { own: string; twin: string }

/** A timeline stop's zones under its name, a dash where it has none; each after its network's name where two networks have zones on the trip. */
export const StopZonesLine = ({ zones, networks }: { zones: StopZones | null; networks: ZoneNetworks | null }) => {
    const { t } = useTranslation();
    const parts = networks && zones
        ? [zones.own && `${networks.own} ${zones.own}`, zones.twin && `${networks.twin} ${zones.twin}`]
        : [`${t('map.vehicleDetails.zone')} ${zones?.own ?? zones?.twin ?? '–'}`];
    return <span data-testid="stop-zones" className="type-note text-muted-foreground tabular-nums">{parts.filter(Boolean).join(', ')}</span>;
};
