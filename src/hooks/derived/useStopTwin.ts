import { useMemo } from 'react';
import type { StopModel } from '@/types';
import { useOverlayNetworks } from '@/hooks/data/useOverlayNetworks';
import { useNetworksInView } from './useNetworksInView';
import { useSelectedStop } from './useSelectedStop';
import { indexBoardable, selectStop, stopTwin } from '@/domain/stops';
import { memoizeLast } from '@/lib/memoize';
import { SHARED_GROUND } from '@/config/map';

export interface StopTwin {
    city: string;
    stopId: string;
    /** The id its network's departures API is asked for (`SelectedStop.departuresId`). */
    departuresId: string | null;
}

const platformGrid = memoizeLast((networks: readonly StopModel[]) =>
    indexBoardable(networks.flatMap(n => n.platforms), SHARED_GROUND.TWIN_STOP_RADIUS_M));
const stationGrid = memoizeLast((networks: readonly StopModel[]) =>
    indexBoardable(networks.flatMap(n => n.stations), SHARED_GROUND.TWIN_STATION_RADIUS_M));

/**
 * The same place in another network shown on the map (`stopTwin`), where the map draws only the selected
 * network's stop.
 */
export const useStopTwin = (): StopTwin | null => {
    const stop = useSelectedStop();
    const networks = useNetworksInView();
    const overlay = useOverlayNetworks(networks).networks;

    return useMemo(() => {
        if (!stop?.board) return null;
        const twin = stopTwin(stop.board, platformGrid(overlay), stationGrid(overlay));
        if (!twin?.city) return null;
        const model = overlay.find(network => network.city === twin.city) ?? null;
        return { city: twin.city, stopId: twin.id, departuresId: selectStop(twin.id, model).departuresId };
    }, [stop, overlay]);
};
