import { skipToken, useQuery } from '@tanstack/react-query';
import { queryKeys } from '@/lib/queryKeys';
import { secondsOfDayIn } from '@/domain/time';
import { DELAY_ESTIMATE_CONFIG } from '@/config/transit';
import { QUERY_TIMING_MS } from '@/config/data';
import { fetchBuildFile } from '@/lib/dataBuild';
import { useDataBuild } from './useDataBuild';
import type { StopTimesFile } from '@shared/stopTimes';

/**
 * The timetable of every trip running in the city's current hour, for estimating delays the feed does not
 * report. `atMs` (the fleet's last update, 0 before the first) picks the hour; the previous hour's file is held while the next loads.
 */
export function useStopTimes(city: string, timeZone: string, enabled: boolean, atMs: number): StopTimesFile | null {
    const hour = String(Math.floor(secondsOfDayIn(timeZone, atMs) / 3600) % 24).padStart(2, '0');
    const build = useDataBuild(city, enabled);
    const { data } = useQuery({
        queryKey: queryKeys.stopTimes(city, build, hour),
        queryFn: build === undefined ? skipToken : ({ client, signal }) => fetchBuildFile<StopTimesFile>(client, city, build, `stop_times/${hour}.json`, signal),
        enabled: enabled && !!city && atMs > 0,
        staleTime: QUERY_TIMING_MS.TRIP_SHAPES_STALE,
        gcTime: QUERY_TIMING_MS.TRIP_SHAPES_GC,
        // The previous hour's file stands in; another build's names trips by other ids.
        placeholderData: (previous, previousQuery) => (previousQuery?.queryKey[2] === build ? previous : undefined),
        refetchInterval: (query) => (query.state.status === 'error' ? DELAY_ESTIMATE_CONFIG.SLICE_RETRY_MS : false),
    });
    return enabled ? data ?? null : null;
}
