/** Zlínský kraj (IDZK) constants beyond its GTFS-RT feeds. */
export const IDZK_CONFIG = {
    /** The network's exclusions, including the ones its GTFS-RT alerts leave out. */
    EXCLUSIONS_URL: 'https://datahub.idzk.cz/rss/vyluky.xml',
    /** Exclusions change over days. */
    EXCLUSIONS_CACHE_S: 900,
    EXCLUSIONS_TIMEOUT_MS: 8000,
    /** How long an alerts request waits for an uncached exclusions read before answering without it. */
    EXCLUSIONS_WAIT_MS: 1500,
} as const;
