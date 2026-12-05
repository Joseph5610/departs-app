import * as z from 'zod/mini';
import { getOrFetch } from '../../_core/feed/cacheManager';
import { appClient } from '../../_core/ApiClient';
import type { CityConfig } from '../../_core/cityConfig';
import { DUK_CONFIG } from './config';

const healthSchema = z.record(z.string(), z.unknown());

/** The sources of `HEALTH_SOURCES` Portabo's health check reports down, as their keys; whatever it does not say is up. */
export function missingSources(health: Record<string, unknown>): string[] {
    return Object.entries(DUK_CONFIG.HEALTH_SOURCES).filter(([name]) => health[name] === false).map(([, key]) => key);
}

/** The Portabo sources down now (`missingSources`); none when the health check itself cannot be read. */
export async function getDukMissingSources(city: CityConfig): Promise<string[]> {
    const baseUrl = city.feed?.baseUrl;
    if (!baseUrl) return [];
    return getOrFetch(`duk_health_${city.slug}`, DUK_CONFIG.HEALTH_TTL_MS, async () => {
        const res = await appClient.fetch(new URL(DUK_CONFIG.HEALTH_PATH, `${baseUrl}/`).toString(), { timeoutMs: DUK_CONFIG.HEALTH_TIMEOUT_MS, headers: { Accept: 'application/json' } }).catch(() => null);
        if (!res?.ok) return [];
        const parsed = healthSchema.safeParse(await res.json().catch(() => null));
        return parsed.success ? missingSources(parsed.data) : [];
    });
}
