import { describe, expect, it } from 'vitest';
import { MemoryStorage } from './memoryStorage';
import { quotaBucket, quotaName, takeQuota } from './quota';

const NOW = Date.parse('2026-10-30T12:00:00Z');
const DAY_MS = 24 * 3600_000;
const LIMIT = 3;

describe('quotaBucket', () => {
    // One network holds a whole IPv6 /64, so counting full addresses would count nothing.
    it('counts IPv6 by its /64, however the address is written', () => {
        expect(quotaBucket('2001:db8:1:2:aaaa::1')).toBe('2001:db8:1:2');
        expect(quotaBucket('2001:0DB8:0001:0002:bbbb:cccc:dddd:eeee')).toBe('2001:db8:1:2');
        expect(quotaBucket('2001:db8::1')).toBe('2001:db8:0:0');
    });

    it('counts IPv4 by its address', () => {
        expect(quotaBucket('203.0.113.7')).toBe('203.0.113.7');
        expect(quotaBucket('::ffff:203.0.113.7')).toBe('::ffff:203.0.113.7');
    });
});

describe('daily quota', () => {
    const fill = async (storage: MemoryStorage, ip: string) => {
        for (let i = 0; i < LIMIT; i++) expect(await takeQuota(storage, ip, LIMIT, NOW)).toMatchObject({ isAllowed: true });
    };

    it('refuses an address past its limit, but no other', async () => {
        const storage = new MemoryStorage();
        await fill(storage, '203.0.113.7');
        expect(await takeQuota(storage, '203.0.113.7', LIMIT, NOW)).toMatchObject({ isAllowed: false });
        expect(await takeQuota(storage, '198.51.100.1', LIMIT, NOW)).toMatchObject({ isAllowed: true });
    });

    it('counts a whole IPv6 network against one quota', async () => {
        const storage = new MemoryStorage();
        await fill(storage, '2001:db8:1:2::1');
        expect(await takeQuota(storage, '2001:db8:1:2:ffff::1', LIMIT, NOW)).toMatchObject({ isAllowed: false });
    });

    it('keeps no address, and is due for deletion a day after its first', async () => {
        const storage = new MemoryStorage();
        await takeQuota(storage, '203.0.113.7', LIMIT, NOW);
        await takeQuota(storage, '198.51.100.1', LIMIT, NOW + 1000);
        expect(JSON.stringify([...storage.data])).not.toMatch(/203\.0\.113|198\.51\.100/);
        expect(storage.alarm).toBe(NOW + DAY_MS);
    });

    it('starts afresh each day, apart for each scope', () => {
        expect(quotaName('ride', NOW)).toBe(quotaName('ride', NOW + 3600_000));
        expect(new Set([quotaName('ride', NOW), quotaName('ride', NOW + DAY_MS), quotaName('disruptions:prague', NOW)]).size).toBe(3);
    });
});
