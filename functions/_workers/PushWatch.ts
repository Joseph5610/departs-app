import { DurableObject } from 'cloudflare:workers';
import { SITE } from '../../shared/site';
import { PUSH } from '../_core/config';
import { quotaName } from '../_core/push/quota';
import type { PushPort, QuotaPort } from '../_core/push/watch';
import { sendPush, vapidAuthorizer, type PushDelivery } from '../_core/push/webPush';
import type { PushQuota } from './PushQuota';

export interface RidePushEnv {
    /** Origin whose `/api` answers vehicle details and alerts; unset in production (`SITE.URL`), a `--var` in local dev. */
    API_ORIGIN?: string;
    VAPID_PRIVATE_KEY: string | undefined;
    PUSH_QUOTA: DurableObjectNamespace<PushQuota>;
}

/** What every push watch shares: taking the endpoint's requests, sending Web Push, reading our `/api` and the daily quota. */
export abstract class PushWatch<Command> extends DurableObject<RidePushEnv> {
    /** Handles a request the endpoint validated; answers the HTTP status. */
    protected abstract handle(command: Command, now: number): Promise<number>;

    async fetch(request: Request): Promise<Response> {
        return new Response(null, { status: await this.handle(await request.json<Command>(), Date.now()) });
    }

    /** Sends this alarm's pushes; null without a VAPID key. */
    protected sender(delivery: PushDelivery, now: number): PushPort | null {
        const { VAPID_PRIVATE_KEY: privateKey } = this.env;
        if (!privateKey) {
            console.error('VAPID_PRIVATE_KEY is not configured; pushes are off.');
            return null;
        }
        const authorize = vapidAuthorizer({ publicKey: SITE.VAPID_PUBLIC_KEY, privateKey, subject: PUSH.VAPID_SUBJECT }, Math.floor(now / 1000));
        // One broken subscription must not stop the watch's other devices.
        return (subscription, payload) => sendPush(subscription, payload, authorize, delivery).catch((error: unknown) => {
            console.error('Push failed', error);
            return 0;
        });
    }

    /** An answer of our `/api`; `missing` on a 404, null when the read failed. */
    protected async readApi<T>(path: string, query: Record<string, string> = {}): Promise<T | 'missing' | null> {
        const url = new URL(path, this.env.API_ORIGIN ?? SITE.URL);
        for (const [name, value] of Object.entries(query)) url.searchParams.set(name, value);
        try {
            const response = await fetch(url);
            if (response.status === 404) return 'missing';
            if (!response.ok) throw new Error(`HTTP ${response.status}`);
            return await response.json<T>();
        } catch (error) {
            console.error('API read failed', url.pathname + url.search, error);
            return null;
        }
    }

    /** The daily quota of new registrations an address has in `scope`; a counter that fails refuses nobody. */
    protected quota(scope: string, limit: number, now: number): QuotaPort {
        const counters = this.env.PUSH_QUOTA;
        return ip => counters.get(counters.idFromName(quotaName(scope, now))).take(ip, limit).catch((error: unknown) => {
            console.error('Quota failed', error);
            return { isAllowed: true };
        });
    }
}
