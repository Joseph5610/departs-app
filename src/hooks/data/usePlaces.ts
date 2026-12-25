import { useQuery } from '@tanstack/react-query';
import type { PlacesFile } from '@/types';
import { buildPlaces, NO_PLACES, type Places } from '@/domain/stops';
import { QUERY_TIMING_MS } from '@/config/data';
import { buildFileQuery, type BuildCopy } from '@/lib/dataBuild';
import { getOrCreate } from '@/lib/memoize';
import { queryKeys } from '@/lib/queryKeys';

const NO_LINKS: PlacesFile = { version: 1, links: [] };

const placesQuery = buildFileQuery({
    queryKey: queryKeys.places,
    load: read => read('places.json'),
    // A file of another format version (before or after a departs-data release) reads as empty.
    parse: (data): PlacesFile => ((data as PlacesFile).version === NO_LINKS.version ? data as PlacesFile : NO_LINKS),
    checkMs: QUERY_TIMING_MS.STATIC_METADATA_STALE,
    gcTime: QUERY_TIMING_MS.STATIC_METADATA_GC,
    onDevice: true,
});

const indexes = new WeakMap<PlacesFile, Places>();
const selectPlaces = ({ file }: BuildCopy<PlacesFile>): Places => getOrCreate(indexes, file, () => buildPlaces(file));

/**
 * The stops networks share (`places/places.json`), read once a stop is open or a second network is in view; `isPending`
 * while it loads, not while a lost connection holds the download back.
 */
export const usePlaces = (enabled: boolean): { places: Places; isPending: boolean } => {
    const { data, isLoading } = useQuery({ ...placesQuery('places'), enabled, select: selectPlaces });
    return { places: data ?? NO_PLACES, isPending: isLoading };
};
