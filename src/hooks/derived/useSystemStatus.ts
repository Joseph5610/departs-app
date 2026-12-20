import { useRideStore } from '@/state/rideStore';
import { usePreferencesStore } from '@/state/preferencesStore';
import { useMemo } from 'react';
import { useNetworkStatus } from '@/hooks/useNetworkStatus';
import { useVehicles } from '@/hooks/data/useVehicles';
import { useDataBuildFailure } from '@/hooks/data/useDataBuild';
import type { DataBuildFailure } from '@shared/staticData';

type SystemStatusType = 'offline' | 'app_error' | 'upstream_offline' | 'stale' | 'partial' | 'timetable_missing' | 'refreshing' | 'healthy';

export interface SystemStatus {
    type: SystemStatusType;
    isOnline: boolean;
    isFetching: boolean;
    dataUpdatedAt: number;
    /** Upstream sources down while the rest is live (`liveStatus.sources.<key>`). */
    missingSources: string[];
    /** Set while the city's timetable builds fail; the last good one covers a day or two, then departures and trip matching run out. */
    timetableFailure: DataBuildFailure | null;
}

const NO_SOURCES: string[] = [];

/** Whole seconds until the next scheduled refresh, 0…intervalS; `now` (from useNow) may trail a just-arrived update. */
export const secondsUntilRefresh = (dataUpdatedAt: number, now: number, intervalS: number): number =>
    Math.max(0, intervalS - Math.max(0, Math.floor((now - dataUpdatedAt) / 1000)));

export const useSystemStatus = (): SystemStatus => {
    const isOnline = useNetworkStatus();
    const { vehicles, isFetching, isError, error, dataUpdatedAt } = useVehicles();
    const selectedCity = usePreferencesStore(s => s.selectedCity);
    const timetableFailure = useDataBuildFailure(selectedCity);

    return useMemo(() => {
        const feedStatus = vehicles?.status;
        const isStale = feedStatus === 'stale';
        const isUpstreamOffline = feedStatus === 'upstream_offline';
        const missingSources = vehicles?.missing_sources ?? NO_SOURCES;

        let type: SystemStatusType = 'healthy';

        if (!isOnline) {
            type = 'offline';
        } else if (timetableFailure) {
            // The root cause: without timetables live vehicles cannot be matched to trips either.
            type = 'timetable_missing';
        } else if (isError) {
            type = error?.isUpstream ? 'upstream_offline' : 'app_error';
        } else if (isUpstreamOffline) {
            type = 'upstream_offline';
        } else if (isStale) {
            type = 'stale';
        } else if (missingSources.length > 0) {
            type = 'partial';
        } else if (isFetching) {
            type = 'refreshing';
        }

        return {
            type,
            isOnline,
            isFetching,
            dataUpdatedAt,
            missingSources,
            timetableFailure
        };
    }, [isOnline, vehicles, isFetching, isError, error, dataUpdatedAt, timetableFailure]);
};

/** Whether the live pill steps aside for the ride cards: a ride is shown and there is nothing to warn about. */
export const useLiveStatusYieldsToRides = (): boolean => {
    const status = useSystemStatus();
    const selectedCity = usePreferencesStore(s => s.selectedCity);
    const hasRide = useRideStore(s => s.trips.some(trip => trip.city === selectedCity) || s.followed?.city === selectedCity);
    const isFiltered = usePreferencesStore(
        s => s.routeTypeFilter.length > 0 || s.delayFilter.length > 0 || s.stopTypeFilter.length > 0
    );
    return hasRide && !isFiltered && (status.type === 'healthy' || status.type === 'refreshing');
};
