import { useMemo } from 'react';
import type { Platform, StopModel } from '@/types';
import { useOverlayNetworks } from '@/hooks/data/useOverlayNetworks';
import { useNetworksInView } from './useNetworksInView';
import { useSelectedStop } from './useSelectedStop';
import { indexBoardable, platformTwins, selectStop, stopTwin } from '@/domain/stops';
import { memoizeLast } from '@/lib/memoize';
import { SHARED_GROUND } from '@/config/map';

export interface StopTwin {
    city: string;
    stopId: string;
    /** The id its network's departures API is asked for (`SelectedStop.departuresId`). */
    departuresId: string | null;
    /** Its network's stops, which name its departures' platforms. */
    model: StopModel | null;
    /** Each platform of the selected stop with its network's platform on the same spot. */
    platforms: ReadonlyArray<readonly [Platform, Platform]>;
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
        const platforms = platformTwins(stop.board.platforms, platformGrid(overlay)).filter(([, other]) => other.city === twin.city);
        return { city: twin.city, stopId: twin.id, departuresId: selectStop(twin.id, model).departuresId, model, platforms };
    }, [stop, overlay]);
};
