/** The part of a Durable Object's storage one day's quota uses. */
export interface QuotaStorage {
    get<T>(key: string): Promise<T | undefined>;
    put<T>(key: string, value: T): Promise<void>;
    setAlarm(scheduledTime: number): Promise<void>;
}

/** Whether an address may register once more, and the hash it is counted under: the same all day, naming no address. */
export interface QuotaAnswer {
    isAllowed: boolean;
    /** Absent when nothing was counted: a renewal, a caller without an address, a counter that failed. */
    address?: string;
}

const DAY_MS = 86_400_000;
const SALT_KEY = 'salt';

const hex = (bytes: Uint8Array): string => [...bytes].map(byte => byte.toString(16).padStart(2, '0')).join('');

/** The name of the counter new registrations of `scope` go to on the day of `now`. */
export const quotaName = (scope: string, now: number): string => `${scope}:${Math.floor(now / DAY_MS)}`;

/** What the quota counts by: an IPv4 address, or an IPv6 address's /64, since one network holds a whole /64 to rotate through. */
export const quotaBucket = (ip: string): string => {
    if (!ip.includes(':') || ip.includes('.')) return ip;
    const [head] = ip.toLowerCase().split('::');
    const groups = head.split(':').filter(Boolean).map(group => group.replace(/^0+(?=.)/, ''));
    return [...groups, '0', '0', '0', '0'].slice(0, 4).join(':');
};

/**
 * Counts one more registration of `ip`; refused once it had `limit` of them. The address is kept only as a hash under a
 * salt drawn for this counter, and the alarm set here is when the counter must be deleted.
 */
export const takeQuota = async (storage: QuotaStorage, ip: string, limit: number, now: number): Promise<QuotaAnswer> => {
    let salt = await storage.get<string>(SALT_KEY);
    if (!salt) {
        salt = hex(crypto.getRandomValues(new Uint8Array(16)));
        await storage.put(SALT_KEY, salt);
        await storage.setAlarm(now + DAY_MS);
    }
    const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${salt}${quotaBucket(ip)}`)));
    const address = hex(digest.slice(0, 16));
    const key = `ip:${address}`;
    const taken = (await storage.get<number>(key)) ?? 0;
    if (taken >= limit) return { isAllowed: false, address };
    await storage.put(key, taken + 1);
    return { isAllowed: true, address };
};
