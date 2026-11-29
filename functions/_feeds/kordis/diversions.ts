import * as z from 'zod/mini';
import { appClient } from '../../_core/ApiClient';
import { createSource, type Snapshot } from '../../_core/feed/source';
import { KORDIS_CONFIG } from './config';

/** One iRIS diversion as Brno open data publishes it; dates are `dd.MM.yyyy HH:mm` Prague wall-clock. */
const kordisDiversionSchema = z.object({
    diversionid: z.number(),
    /** The closure's number, shared by the records KORDIS posts for one closure (a short notice, then a detailed one). */
    number_: z.nullable(z.string()),
    title: z.string(),
    publictext: z.nullable(z.string()),
    /** Comma-separated line names, the same strings the RT feed sends as `routeId`. */
    affectedlines: z.nullable(z.string()),
    /** iRIS kind: V výluka, D dopravní opatření, P provozní omezení, Z přesun zastávky. */
    type_: z.nullable(z.string()),
    validfrom: z.nullable(z.string()),
    validto: z.nullable(z.string()),
    /** WGS84 point of the closure, as iRIS places it. */
    latitude: z.nullable(z.number()),
    longitude: z.nullable(z.number()),
});

export type KordisDiversion = z.infer<typeof kordisDiversionSchema>;

const diversionFeatureSchema = z.object({ attributes: kordisDiversionSchema });
/** ArcGIS answers a failed query with 200 and an `error` body instead of `features`. */
const arcGisResponseSchema = z.object({ features: z.array(z.unknown()) });

async function fetchDiversions(): Promise<KordisDiversion[] | null> {
    try {
        const response = await appClient.fetch(KORDIS_CONFIG.DIVERSIONS_URL, {
            cacheTtl: KORDIS_CONFIG.DIVERSIONS_CACHE_S,
            timeoutMs: KORDIS_CONFIG.DIVERSIONS_TIMEOUT_MS,
        });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const body = arcGisResponseSchema.safeParse(await response.json());
        if (!body.success) throw new Error('no features in response');
        // One malformed record is skipped, not the whole list.
        return body.data.features.flatMap(feature => {
            const parsed = diversionFeatureSchema.safeParse(feature);
            return parsed.success ? [parsed.data.attributes] : [];
        });
    } catch (e) {
        console.warn(`[KORDIS diversions] read failed: ${e instanceof Error ? e.message : e}`);
        return null;
    }
}

const source = createSource<KordisDiversion[]>({
    key: 'kordis_diversions',
    ttlMs: KORDIS_CONFIG.DIVERSIONS_CACHE_S * 1000,
    read: fetchDiversions,
    isEmpty: (data) => data.length === 0,
});

/** The diversions, re-read at most once per `DIVERSIONS_CACHE_S`; a failed read keeps the last good one, null when there never was one. */
export function getKordisDiversions(): Promise<Snapshot<KordisDiversion[]> | null> {
    return source();
}
