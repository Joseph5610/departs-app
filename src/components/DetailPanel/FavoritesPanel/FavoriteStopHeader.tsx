import { useMemo } from 'react';
import { useGeolocationStore } from '@/state/geolocationStore';
import { getStopDistanceInfo } from '@/domain/stops';
import { SectionTitle } from '@/components/SectionTitle';
import { WalkDistance } from '@/components/WalkDistance';
import { StopLead } from './StopLead';
import type { StopGlance } from '@/types';

interface FavoriteStopHeaderProps {
    stop: StopGlance;
    onOpen: () => void;
    /** Off where the walk does not matter, as on the home sheet's favourites. */
    withDistance?: boolean;
}

/** The header over a favourite stop's card, for pinned stops and pinned lines alike: the stop, which opens its board, and the walk there. */
export const FavoriteStopHeader = ({ stop, onOpen, withDistance = true }: FavoriteStopHeaderProps) => {
    const userLocation = useGeolocationStore(s => s.userLocation);
    const accuracyM = useGeolocationStore(s => s.accuracyM);
    const distance = useMemo(() => getStopDistanceInfo(userLocation, stop.pos, accuracyM), [userLocation, stop.pos, accuracyM]);

    return (
        <div className="flex min-h-7 items-center gap-2">
            <div className="min-w-0 flex-1">
                <SectionTitle onOpen={onOpen} lead={<StopLead stop={stop} />}>{stop.name}</SectionTitle>
            </div>
            {withDistance && distance && <WalkDistance info={distance} className="type-meta" />}
        </div>
    );
};
