import { CACHE_TTL } from '../../_core/config';

/** Zlínský kraj (IDZK) constants beyond its GTFS-RT feeds. */
export const IDZK_CONFIG = {
    /** The network's exclusions, including the ones its GTFS-RT alerts leave out. */
    EXCLUSIONS_URL: 'https://datahub.idzk.cz/rss/vyluky.xml',
    /** No longer than the RT alerts are kept, or an exclusion withdrawn from both feeds would come back from the older RSS copy. */
    EXCLUSIONS_CACHE_S: CACHE_TTL.RSS_INCIDENTS,
    /** While the RSS cannot be read, its last copy is served this long; an exclusion may have been withdrawn since. */
    EXCLUSIONS_MAX_AGE_S: 3600,
    EXCLUSIONS_TIMEOUT_MS: 8000,
    /** How long an alerts request waits for an uncached exclusions read before answering without it. */
    EXCLUSIONS_WAIT_MS: 1500,
} as const;
