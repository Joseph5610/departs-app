import { DurableObject } from 'cloudflare:workers';
import { takeQuota, type QuotaAnswer } from '../_core/push/quota';

/** One day's count of new push registrations per address (`_core/push/quota.ts`), named by `quotaName`; it deletes itself a day after its first. */
export class PushQuota extends DurableObject {
    take(ip: string, limit: number): Promise<QuotaAnswer> {
        return takeQuota(this.ctx.storage, ip, limit, Date.now());
    }

    alarm(): Promise<void> {
        return this.ctx.storage.deleteAll();
    }
}
