import { createSource, type Snapshot } from '../../_core/feed/source';
import { appClient } from '../../_core/ApiClient';
import type { CityConfig } from '../../_core/cityConfig';
import { CACHE_TTL } from '../../_core/config';
import { decodeTripUpdates, type TripDelays } from '../../_core/gtfsRtDecode';

const sources = new Map<string, () => Promise<Snapshot<TripDelays> | null>>();

function sourceFor(city: CityConfig, url: string) {
    let source = sources.get(city.slug);
    if (source) return source;

    source = createSource<TripDelays>({
        key: `gtfs_rt_trip_updates_${city.slug}`,
        // Read on the vehicles' window, which upstreams publish together with.
        ttlMs: CACHE_TTL.VEHICLES * 1000,
        isEmpty: (delays) => delays.size === 0,
        read: async () => {
            try {
                const res = await appClient.fetch(url, { cache: 'no-store' });
                if (!res.ok) {
                    console.warn(`[GTFS-RT] TripUpdates fetch failed for ${city.slug}: ${res.status}`);
                    return null;
                }
                return decodeTripUpdates(new Uint8Array(await res.arrayBuffer()));
            } catch (e) {
                console.warn(`[GTFS-RT] TripUpdates unavailable for ${city.slug}:`, e instanceof Error ? e.message : e);
                return null;
            }
        },
    });
    sources.set(city.slug, source);
    return source;
}

/**
 * The live delays of the city's GTFS-RT TripUpdates feed (`feed.tripUpdatesUrl`), re-read at most once
 * per `CACHE_TTL.VEHICLES`. Undefined for a city without one, or that has never been read.
 */
export async function getGtfsRtTripDelays(city: CityConfig): Promise<TripDelays | undefined> {
    const url = city.feed?.tripUpdatesUrl;
    if (typeof url !== 'string') return undefined;
    return (await sourceFor(city, url)())?.data;
}
