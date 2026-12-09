import { useMemo } from 'react';
import type React from 'react';
import { useGeolocationStore } from '@/state/geolocationStore';
import { getStopDistanceInfo } from '@/domain/stops';
import { SectionTitle } from '@/components/SectionTitle';
import { WalkDistance } from '@/components/WalkDistance';
import { StopLead } from './StopLead';
import type { BoardStop } from '@/types';

interface FavoriteStopHeaderProps {
    stop: BoardStop;
    onOpen: () => void;
    /** What ends the header, such as the stop's unpin star. */
    action?: React.ReactNode;
}

/** The header over a favourite stop's card, for pinned stops and pinned lines alike: the stop, which opens its board, and the walk there. */
export const FavoriteStopHeader = ({ stop, onOpen, action }: FavoriteStopHeaderProps) => {
    const userLocation = useGeolocationStore(s => s.userLocation);
    const accuracyM = useGeolocationStore(s => s.accuracyM);
    const distance = useMemo(() => getStopDistanceInfo(userLocation, stop.pos, accuracyM), [userLocation, stop.pos, accuracyM]);

    return (
        <div className="flex min-h-7 items-center gap-2">
            <div className="min-w-0 flex-1">
                <SectionTitle onOpen={onOpen} lead={<StopLead stop={stop} />}>{stop.name}</SectionTitle>
            </div>
            {distance && <WalkDistance info={distance} className="type-meta" />}
            {action}
        </div>
    );
};
