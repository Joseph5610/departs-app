import * as z from 'zod/mini';
import { getOrFetch } from '../../_core/feed/cacheManager';
import { createSource, type Snapshot } from '../../_core/feed/source';
import { appClient } from '../../_core/ApiClient';
import type { CityConfig } from '../../_core/cityConfig';
import { ApiError } from '../../_core/errors';
import { currentBuild } from '../../_core/staticData';
import { isFields, num, str } from '../../_core/utils/fields';
import { JIHLAVA_CONFIG } from './config';

/** One vehicle of the city's live ArcGIS layer. */
export interface JihlavaVehicleReport {
    vehicleId: string;
    /** Public line name (A, 4, Š2). */
    lineName: string;
    /** Seconds; positive is late. */
    delaySecs: number | null;
    latitude: number;
    longitude: number;
    bearing: number | null;
    /** ELP id of the last stop reached, and its name. */
    lastStop: number | null;
    lastName: string;
    /** ELP post (platform) of that stop. */
    lastPost: number | null;
    /** km/h. */
    speed: number | null;
    /** ELP id of the destination. */
    finalStop: number | null;
    finalName: string;
    /** `trolejbus` or `autobus`. */
    kind: string;
}

/** Envelope only: the loop reads each feature field by field. */
const layerSchema = z.object({ features: z.array(z.unknown()) });

/** One feature's attributes; null without an id, a line or a position. */
export function toReport(raw: unknown): JihlavaVehicleReport | null {
    if (!isFields(raw) || !isFields(raw.attributes)) return null;
    const a = raw.attributes;
    const id = num(a.carnum);
    const latitude = num(a.latitude);
    const longitude = num(a.longitude);
    const lineName = str(a.linka)?.trim();
    if (id === undefined || !latitude || !longitude || !lineName) return null;
    const delay = num(a.delayinmins);
    return {
        vehicleId: String(id),
        lineName,
        delaySecs: delay !== undefined ? delay * 60 : null,
        latitude,
        longitude,
        bearing: num(a.azimut) ?? null,
        lastStop: num(a.laststopid) || null,
        lastName: str(a.posledni)?.trim() ?? '',
        lastPost: num(a.lastpostid) ?? null,
        speed: num(a.speed) ?? null,
        finalStop: num(a.finalstopid) || null,
        finalName: str(a.konecna)?.trim() ?? '',
        kind: str(a.typ) ?? '',
    };
}

/** The live layer as a snapshot; a failed read keeps the last good one, null only when there has never been one. */
export async function getJihlavaVehicleSnapshot(city: CityConfig): Promise<Snapshot<JihlavaVehicleReport[]> | null> {
    const url = city.feed?.realtimeUrl;
    if (!url) throw new ApiError(`No realtimeUrl configured for city: ${city.slug}`, 501);

    return createSource<JihlavaVehicleReport[]>({
        key: `jihlava_vehicles_${city.slug}`,
        ttlMs: JIHLAVA_CONFIG.FEED_TTL_MS,
        read: async () => {
            const query = new URLSearchParams({
                where: '1=1',
                outFields: JIHLAVA_CONFIG.VEHICLE_FIELDS.join(','),
                returnGeometry: 'false',
                f: 'json',
            });
            const res = await appClient.fetch(`${url}?${query}`, { headers: { Accept: 'application/json' } }).catch((err) => {
                console.warn(`[${city.slug}] Fetch error:`, err?.message || err);
                return null;
            });
            if (!res || !res.ok) {
                console.warn(`[${city.slug}] Failed to fetch vehicles: ${res?.status}`);
                return null;
            }
            const parsed = layerSchema.safeParse(await res.json().catch(() => null));
            if (!parsed.success) return null;

            const out: JihlavaVehicleReport[] = [];
            for (const raw of parsed.data.features) {
                const report = toReport(raw);
                if (report) out.push(report);
            }
            return out;
        },
    })();
}

/** The live layer's reports alone. Throws when it has never been readable. */
export async function getJihlavaVehicleFeed(city: CityConfig): Promise<JihlavaVehicleReport[]> {
    const snapshot = await getJihlavaVehicleSnapshot(city);
    if (!snapshot) throw new ApiError(`Jihlava realtime fetch failed for city: ${city.slug}`, 502);
    return snapshot.data;
}

/** ELP stop id -> station id, as departs-data publishes it; empty before that file is rolled out. */
export async function getElpStations(city: CityConfig): Promise<ReadonlyMap<number, string>> {
    const build = await currentBuild(city.slug);
    return getOrFetch(`${build.key}/elp_stations`, JIHLAVA_CONFIG.ELP_STATIONS_TTL_MS, async () => {
        const res = await build.fetch(JIHLAVA_CONFIG.ELP_STATIONS_FILE).catch(() => null);
        if (!res || !res.ok) return new Map<number, string>();
        const data = await res.json().catch(() => null) as Record<string, string> | null;
        return new Map(Object.entries(data ?? {}).map(([elp, station]) => [Number(elp), station]));
    }, (map) => map.size === 0);
}
