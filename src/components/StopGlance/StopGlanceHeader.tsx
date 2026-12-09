import type React from 'react';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { useGeolocationStore } from '@/state/geolocationStore';
import { getStopDistanceInfo } from '@/domain/stops';
import { SectionTitle } from '@/components/SectionTitle';
import { WalkDistance } from '@/components/WalkDistance';
import { StopLead } from './StopLead';
import type { StopGlance } from '@/types';

interface StopGlanceHeaderProps {
    /** Undefined for a pinned stop that no longer resolves, named as unknown. */
    stop: StopGlance | undefined;
    /** Makes the name a link to the stop's board. */
    onOpen?: () => void;
    /** Off where the walk does not matter, as on the home sheet's favourites. */
    withDistance?: boolean;
    /** What takes the walk's place at the end, e.g. a drag handle. */
    trailing?: React.ReactNode;
}

/** The header over a stop's card, pinned or nearby: the stop, which opens its board, and the walk there. */
export const StopGlanceHeader = ({ stop, onOpen, withDistance = true, trailing }: StopGlanceHeaderProps) => {
    const { t } = useTranslation();
    const userLocation = useGeolocationStore(s => s.userLocation);
    const accuracyM = useGeolocationStore(s => s.accuracyM);
    const pos = stop?.pos;
    const distance = useMemo(() => (withDistance && pos ? getStopDistanceInfo(userLocation, pos, accuracyM) : null), [withDistance, userLocation, pos, accuracyM]);

    return (
        <div className="flex min-h-7 items-center gap-2">
            <div className="min-w-0 flex-1">
                <SectionTitle onOpen={stop ? onOpen : undefined} lead={stop && <StopLead stop={stop} />}>{stop?.name ?? t('favorites.unknownStop')}</SectionTitle>
            </div>
            {trailing ?? (distance && <WalkDistance info={distance} className="type-meta" />)}
        </div>
    );
};
