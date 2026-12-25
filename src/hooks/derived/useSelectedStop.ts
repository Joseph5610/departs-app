import { useRouteParams } from '@/hooks/useRouteParams';
import { useOpenedCity } from '@/hooks/useOpenedCity';
import { useResolvedStop } from '@/hooks/data/useStops';

/** The stop the URL opens (or `stopId`, when given), resolved against its own network's stop list. */
export const useSelectedStop = (stopId?: string | null) => {
    const route = useRouteParams();
    return useResolvedStop(useOpenedCity(), stopId === undefined ? route.stopId : stopId);
};
