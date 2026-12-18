import { useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useStopsBuildOutdated, stopsQueryOptions } from '@/hooks/data/useStops';
import { usePreferencesStore } from '@/state/preferencesStore';

/** Downloads the selected city's stops again once a newer data build is published. Mount exactly once (MapController). */
export const useStopsBuildRefresh = () => {
    const client = useQueryClient();
    const city = usePreferencesStore(s => s.selectedCity);
    const outdated = useStopsBuildOutdated();

    useEffect(() => {
        if (outdated) void client.refetchQueries({ queryKey: stopsQueryOptions(city).queryKey, exact: true });
    }, [outdated, client, city]);
};
