import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AppAlert, CityRequestContext } from '../../../_core/types';
import { IDZK_CONFIG } from '../../../_feeds/idzk/config';

const NOW = Date.parse('2026-12-22T12:00:00Z');
const RSS = '<rss><channel><item><title>Výluka</title><guid>vyluka-2</guid><description>Text</description></item></channel></rss>';
const ctx = { waitUntil: () => undefined } as unknown as CityRequestContext;
const rt = { getAlerts: async () => ({ alerts: [{ guid: 'vyluka-1' } as AppAlert] }) };

/** A service on a fresh isolate: the feed cache and the last read live in modules. */
const freshService = async () => {
    vi.resetModules();
    const { IdzkAlertsService } = await import('./IdzkAlertsService');
    return new IdzkAlertsService(rt, 'Europe/Prague');
};
const guidsOf = ({ alerts }: { alerts: AppAlert[] }) => alerts.map(alert => alert.guid);

describe('IdzkAlertsService', () => {
    beforeEach(() => {
        vi.useFakeTimers({ now: NOW });
        vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    });
    afterEach(() => {
        vi.useRealTimers();
        vi.unstubAllGlobals();
        vi.restoreAllMocks();
    });

    it('adds the RSS exclusions to the RT alerts', async () => {
        vi.stubGlobal('fetch', async () => new Response(RSS));
        expect(guidsOf(await (await freshService()).getAlerts(ctx))).toEqual(['vyluka-1', 'vyluka-2']);
    });

    it('answers with the RT alerts alone, marked partial, when the RSS is down', async () => {
        vi.stubGlobal('fetch', async () => new Response('', { status: 503 }));
        expect(await (await freshService()).getAlerts(ctx)).toEqual({ alerts: [{ guid: 'vyluka-1' }], is_partial: true });
    });

    it('keeps the last read exclusions when a re-read hangs', async () => {
        vi.stubGlobal('fetch', async () => new Response(RSS));
        const service = await freshService();
        await service.getAlerts(ctx);

        vi.stubGlobal('fetch', () => new Promise(() => undefined));
        vi.advanceTimersByTime(IDZK_CONFIG.EXCLUSIONS_CACHE_S * 1000 + 1);
        const answer = service.getAlerts(ctx);
        await vi.advanceTimersByTimeAsync(IDZK_CONFIG.EXCLUSIONS_WAIT_MS);
        expect(guidsOf(await answer)).toEqual(['vyluka-1', 'vyluka-2']);
    });

    // An exclusion may have been withdrawn since the RSS was last read.
    it('drops the last read exclusions once they are too old', async () => {
        vi.stubGlobal('fetch', async () => new Response(RSS));
        const service = await freshService();
        await service.getAlerts(ctx);

        vi.stubGlobal('fetch', async () => new Response('', { status: 503 }));
        vi.advanceTimersByTime(IDZK_CONFIG.EXCLUSIONS_MAX_AGE_S * 1000 + 1);
        expect(await service.getAlerts(ctx)).toEqual({ alerts: [{ guid: 'vyluka-1' }], is_partial: true });
    });
});
