import type { QuotaAnswer } from './quota';
import type { PushTarget } from './webPush';

/** The part of a Durable Object's storage a push watch uses. */
export interface WatchStorage {
    get<T>(key: string): Promise<T | undefined>;
    put<T>(key: string, value: T): Promise<void>;
    delete(key: string): Promise<boolean>;
    delete(keys: string[]): Promise<number>;
    list<T>(options: { prefix: string; startAfter?: string; limit?: number }): Promise<Map<string, T>>;
    deleteAll(): Promise<void>;
    getAlarm(): Promise<number | null>;
    setAlarm(scheduledTime: number): Promise<void>;
}

/** Sends a push, answering the push service's status (0: it threw). */
export type PushPort = (subscription: PushTarget, payload: string) => Promise<number>;

/** Counts a new registration against its address's daily quota. */
export type QuotaPort = (ip: string) => Promise<QuotaAnswer>;

/**
 * Whether a registration may go on: a new one takes from its address's quota, a renewal doesn't. The quota is counted
 * in another object, so storage may have changed meanwhile: read it after this, not before.
 */
export const admit = async (isRenewal: boolean, ip: string | null | undefined, takeQuota: QuotaPort): Promise<QuotaAnswer> =>
    isRenewal || !ip ? { isAllowed: true } : takeQuota(ip);
