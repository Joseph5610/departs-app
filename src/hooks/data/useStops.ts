import '@/lib/zodConfig';
import { z } from 'zod/mini';
import { useQuery } from '@tanstack/react-query';
import type { RouteInfo, SelectedStop, StopModel, StopsFile } from '@/types';
import { useMemo } from 'react';
import { getOrCreate } from '@/lib/memoize';
import { usePreferencesStore } from '@/state/preferencesStore';
import { QUERY_TIMING_MS, DEVICE_CACHE } from '@/config/data';
import { buildFileQuery, type BuildCopy } from '@/lib/dataBuild';
import { buildStopModel, selectStop } from '@/domain/stops';
import { queryKeys } from '@/lib/queryKeys';
import { routesFileSchema } from './useRouteMetadata';

/** A city's stops with the routes their ids name; what the app builds from them is derived on every load. */
interface StopFiles {
    file: StopsFile;
    routes: Record<string, RouteInfo>;
}

/** Checks the stop file's version; departs-data validates every station and platform before publishing them. */
const stopFilesSchema = z.object({
    file: z.looseObject({ version: z.literal(DEVICE_CACHE.STOPS_FILE_VERSION) }),
    routes: routesFileSchema,
});

const stopFilesQuery = buildFileQuery({
    queryKey: city => queryKeys.stops(city, DEVICE_CACHE.VERSION),
    // Route ids may change with every feed, so the routes come with the stops, never from their own cached copy.
    load: async (read) => {
        const [file, routes] = await Promise.all([read('stops.json'), read('routes.json')]);
        return { file, routes };
    },
    parse: (data): StopFiles => {
        stopFilesSchema.parse(data);
        return data as StopFiles;
    },
    checkMs: QUERY_TIMING_MS.STOPS_STALE,
    gcTime: Infinity,
    onDevice: true,
});

/** One stop model per fetched files, shared by every observer of a city (the map, its neighbours' overlay). */
const models = new WeakMap<StopFiles, StopModel>();
const selectModel = ({ file: files }: BuildCopy<StopFiles>): StopModel => getOrCreate(models, files, () => buildStopModel(files.file, files.routes));

export const stopsQueryOptions = (city: string) => ({ ...stopFilesQuery(city), select: selectModel });

/**
 * Fetches a city's prebuilt stop list (the selected city's by default) from the static data host, kept on the device (IndexedDB) across launches,
 * as stations holding their platforms, with every id and alias resolving to its stop.
 */
export const useStops = (city?: string) => {
    const selectedCity = usePreferencesStore(s => s.selectedCity);

    const query = useQuery(stopsQueryOptions(city ?? selectedCity));

    const model = query.data ?? null;
    const updatedAt = query.data ? query.dataUpdatedAt : null;
    const isLoading = query.isLoading;

    return useMemo(() => ({ model, updatedAt, isLoading }), [model, updatedAt, isLoading]);
};

/** The stop `stopId` opens in `city`, with the id its departures are requested by. */
export const useResolvedStop = (city: string, stopId: string | null): SelectedStop | null => {
    const { model } = useStops(city);
    return useMemo(() => (stopId ? selectStop(stopId, model) : null), [stopId, model]);
};
