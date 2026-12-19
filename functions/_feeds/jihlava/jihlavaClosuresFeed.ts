import { appClient } from '../../_core/ApiClient';
import { createSource, type Snapshot } from '../../_core/feed/source';
import { isFields, num, str } from '../../_core/utils/fields';
import { JIHLAVA_CONFIG } from './config';

/** One feature of the city's closure layers; dates are epoch ms. */
export interface JihlavaClosure {
    id: string;
    kind: string;
    title: string;
    text: string | null;
    from: number | null;
    to: number | null;
    /** A point of the closure: the feature's own, or a line's middle vertex. */
    location: { lat: number; lon: number } | null;
}

/** An ArcGIS layer's features, read field by field; null when the answer has none (a failed query). */
const layerFeatures = (body: unknown): unknown[] | null => (isFields(body) && Array.isArray(body.features) ? body.features : null);

const pointOf = (geometry: unknown): JihlavaClosure['location'] => {
    if (!isFields(geometry)) return null;
    const x = num(geometry.x);
    const y = num(geometry.y);
    if (x !== undefined && y !== undefined) return { lat: y, lon: x };
    const path = Array.isArray(geometry.paths) ? geometry.paths[0] : undefined;
    const vertex: unknown = Array.isArray(path) ? path[Math.floor(path.length / 2)] : undefined;
    return Array.isArray(vertex) && typeof vertex[0] === 'number' && typeof vertex[1] === 'number' ? { lat: vertex[1], lon: vertex[0] } : null;
};

/** One feature; null without a title. */
export function toClosure(raw: unknown): JihlavaClosure | null {
    if (!isFields(raw) || !isFields(raw.attributes)) return null;
    const a = raw.attributes;
    const title = str(a.popis)?.trim();
    if (!title) return null;
    return {
        id: str(a.globalid) ?? title,
        kind: str(a.typ)?.trim() ?? '',
        title,
        text: str(a.poznamka)?.trim() || null,
        from: num(a.datum_od) ?? null,
        to: num(a.datum_do) ?? null,
        location: pointOf(raw.geometry),
    };
}

async function readLayer(url: string): Promise<JihlavaClosure[] | null> {
    const query = new URLSearchParams({ where: '1=1', outFields: JIHLAVA_CONFIG.CLOSURE_FIELDS.join(','), outSR: '4326', f: 'json' });
    const res = await appClient.fetch(`${url}?${query}`, { headers: { Accept: 'application/json' } }).catch(() => null);
    if (!res || !res.ok) return null;
    // ArcGIS answers a failed query with 200 and an `error` body instead of `features`.
    const features = layerFeatures(await res.json().catch(() => null));
    if (!features) return null;
    const out: JihlavaClosure[] = [];
    for (const feature of features) {
        const closure = toClosure(feature);
        if (closure) out.push(closure);
    }
    return out;
}

const source = createSource<JihlavaClosure[]>({
    key: 'jihlava_closures',
    ttlMs: JIHLAVA_CONFIG.CLOSURES_TTL_MS,
    read: async () => {
        const layers = await Promise.all(JIHLAVA_CONFIG.CLOSURE_LAYER_URLS.map(readLayer));
        if (layers.some(layer => layer === null)) {
            console.warn('[jihlava] closure layers read failed');
            return null;
        }
        return layers.flatMap(layer => layer ?? []);
    },
});

/** Both closure layers' features; a failed read keeps the last good one, null when there never was one. */
export function getJihlavaClosures(): Promise<Snapshot<JihlavaClosure[]> | null> {
    return source();
}
