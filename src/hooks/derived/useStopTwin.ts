import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useVisibleCities } from '@/hooks/data/useCities';
import { usePlaces } from '@/hooks/data/usePlaces';
import { stopsQueryOptions } from '@/hooks/data/useStops';
import { useOpenedCity } from '@/hooks/useOpenedCity';
import { sharingCity, stopTwin, type StopTwin } from '@/domain/stops';
import { useSelectedStop } from './useSelectedStop';

/** The selected stop's place in the network sharing it (`places.json`), wherever the map is. */
export const useStopTwin = (): StopTwin | null => {
    const board = useSelectedStop()?.board ?? null;
    const ownCity = useOpenedCity();
    const cities = useVisibleCities();
    const { places } = usePlaces(!!board);
    const city = useMemo(() => (board ? sharingCity(board, ownCity, cities.map(c => c.slug), places) : null), [board, ownCity, cities, places]);
    const { data: model } = useQuery({ ...stopsQueryOptions(city ?? ''), enabled: !!city });
    return useMemo(() => (board && city && model ? stopTwin(board, ownCity, city, model, places) : null), [board, ownCity, city, model, places]);
};
