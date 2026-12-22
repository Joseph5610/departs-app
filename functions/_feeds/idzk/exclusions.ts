import { appClient } from '../../_core/ApiClient';
import { createSource, type Snapshot } from '../../_core/feed/source';
import { readRssItems, type RssItem } from '../../_core/utils/rssItems';
import { IDZK_CONFIG } from './config';

async function fetchExclusions(): Promise<RssItem[] | null> {
    try {
        const response = await appClient.fetch(IDZK_CONFIG.EXCLUSIONS_URL, {
            // An edge copy would add its age to the one kept here, and would keep a bad page answered with 200.
            cache: 'no-store',
            timeoutMs: IDZK_CONFIG.EXCLUSIONS_TIMEOUT_MS,
        });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const xml = await response.text();
        // No items is a valid answer (nothing is closed); a page without a channel is not.
        if (!xml.includes('<channel')) throw new Error('no RSS channel in response');
        return readRssItems(xml);
    } catch (e) {
        console.warn(`[IDZK exclusions] read failed: ${e instanceof Error ? e.message : e}`);
        return null;
    }
}

const source = createSource<RssItem[]>({
    key: 'idzk_exclusions',
    ttlMs: IDZK_CONFIG.EXCLUSIONS_CACHE_S * 1000,
    read: fetchExclusions,
});

/** The exclusions RSS, re-read at most once per `EXCLUSIONS_CACHE_S`; a failed read keeps the last good one, null when there never was one. */
export function getIdzkExclusions(): Promise<Snapshot<RssItem[]> | null> {
    return source();
}
