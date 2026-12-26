import { useTranslation } from 'react-i18next';
import type { StopZones } from '@/domain/vehicles';

/** The names of the open trip's network and of the other one, where both have zones on the trip. */
export interface ZoneNetworks { own: string; twin: string }

const Zone = ({ network, zone }: { network?: string; zone: string }) => (
    <span className="flex items-center gap-1.5 whitespace-nowrap">
        {network && <span>{network}</span>}
        <span className="font-semibold text-foreground tabular-nums">{zone}</span>
    </span>
);

/** The zones the timeline's stops below are in, up to the next heading; each under its network's name where two networks have zones on the trip. */
export const ZoneHeading = ({ zones, networks }: { zones: StopZones; networks: ZoneNetworks | null }) => {
    const { t } = useTranslation();
    return (
        <div data-testid="zone-heading" className="flex h-7.5 items-center gap-3 type-control text-muted-foreground">
            <span>{t('map.vehicleDetails.zone')}</span>
            {zones.own && <Zone network={networks?.own} zone={zones.own} />}
            {zones.twin && <Zone network={networks?.twin} zone={zones.twin} />}
            <span aria-hidden="true" className="h-px flex-1 bg-border" />
        </div>
    );
};
