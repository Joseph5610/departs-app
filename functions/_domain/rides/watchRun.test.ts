import { beforeEach, describe, expect, it, vi } from 'vitest';
import { TRIP_RULES } from '../../../shared/rides';
import { RIDE_PUSH } from '../../_core/config';
import { MIN, NOW, read, scheduledAt, type World } from './testTrip';
import type { WatchBoard } from './tripWatch';
import { MemoryStorage } from '../../_core/push/memoryStorage';
import type { QuotaPort, WatchStorage } from '../../_core/push/watch';
import { handleRequest, runAlarm, type Rider, type WatchPorts } from './watchRun';

interface Pushed {
    device: string;
    title: string;
    body: string;
    /** Minutes from NOW. */
    at: number;
    status: number;
}

const endpoint = (device: string) => `https://fcm.googleapis.com/fcm/send/${device}`;
const deviceOf = (url: string) => url.slice(url.lastIndexOf('/') + 1);

// Boards at stop 3 (timetabled at +12 min) with a 5 min alert, gets off at stop 6 (+24 min).
const BOARD: WatchBoard = { sequence: 3, scheduledMs: scheduledAt(3), leadMin: 5 };
const TEXTS = Object.fromEntries((['soon', 'cancelled', 'next', 'arrived'] as const).map(alert => [alert, { title: alert, body: `{min} min` }]));

const unlimited: QuotaPort = async () => ({ isAllowed: true });

const add = (storage: WatchStorage, device: string, at: number, rider: { board?: WatchBoard | null; exitSequence?: number | null } = {}, takeQuota = unlimited) =>
    handleRequest(storage, {
        action: 'add',
        trip: { city: 'prague', tripId: 'trip-1' },
        ip: '203.0.113.7',
        rider: {
            subscription: { endpoint: endpoint(device), keys: { p256dh: 'p', auth: 'a' } },
            exitSequence: rider.exitSequence === undefined ? 6 : rider.exitSequence,
            board: rider.board === undefined ? BOARD : rider.board,
            texts: TEXTS,
            navigate: 'https://departs.app/prague/trip/trip-1',
        },
    }, at, takeQuota);

/** Fires the watch's alarms in time order, as the runtime does, until none is left or `untilMin` passes. */
const run = async (storage: MemoryStorage, world: World, { untilMin = 300, status = () => 201, onPush, onRead, missing = false }: {
    untilMin?: number;
    /** The push service's answer to each push. */
    status?: (pushed: Omit<Pushed, 'status'>) => number;
    onPush?: (at: number) => Promise<void>;
    /** Runs while the alarm waits on a read, as a request the Durable Object lets in meanwhile. */
    onRead?: (at: number) => Promise<void>;
    /** The API answers that the trip doesn't exist. */
    missing?: boolean;
} = {}) => {
    const pushed: Pushed[] = [];
    const reads: number[] = [];
    while (storage.alarm !== null && storage.alarm <= NOW + untilMin * MIN) {
        const now = storage.alarm;
        storage.alarm = null;
        const ports: WatchPorts = {
            readDetail: async () => {
                reads.push(now);
                await onRead?.(now);
                return missing ? 'missing' : read(world, now);
            },
            push: async (subscription, payload) => {
                const { title, body } = (JSON.parse(payload) as { notification: { title: string; body: string } }).notification;
                const sent = { device: deviceOf(subscription.endpoint), title, body, at: (now - NOW) / MIN };
                const answer = status(sent);
                pushed.push({ ...sent, status: answer });
                await onPush?.(now);
                return answer;
            },
        };
        await runAlarm(storage, ports, now);
        if (storage.alarm !== null && storage.alarm <= now) throw new Error(`alarm set for ${new Date(now).toISOString()} again: the watch would loop`);
    }
    return { pushed, reads, delivered: pushed.filter(p => p.status >= 200 && p.status < 300) };
};

const titles = (pushed: Pushed[], device = 'a') => pushed.filter(p => p.device === device).map(p => p.title);

describe('trip watch alarms', () => {
    let storage: MemoryStorage;
    beforeEach(() => {
        storage = new MemoryStorage();
        vi.spyOn(console, 'log').mockImplementation(() => undefined);
    });

    it('pushes the boarding alert, next and arrived once each, then forgets the trip', async () => {
        await add(storage, 'a', NOW);
        const { delivered } = await run(storage, {});
        expect(titles(delivered)).toEqual(['soon', 'next', 'arrived']);
        expect(delivered[0].body).toMatch(/^[56] min$/);
        expect(storage.data.size).toBe(0);
        expect(storage.alarm).toBeNull();
    });

    // Durable Object writes are metered per key: an alarm writes its run time and read history, riders only on a change.
    it('writes two watch keys per alarm', async () => {
        await add(storage, 'a', NOW);
        const put = vi.spyOn(storage, 'put');
        const { reads } = await run(storage, {});
        const watchWrites = put.mock.calls.filter(([key]) => !key.startsWith('rider:')).map(([key]) => key);
        expect(watchWrites).toEqual(reads.flatMap(() => ['ranAt', 'reads']));
    });

    it('gives each rider on the trip their own alerts', async () => {
        await add(storage, 'a', NOW);
        await add(storage, 'b', NOW, { board: { ...BOARD, leadMin: 2 }, exitSequence: null });
        const { delivered } = await run(storage, {});
        expect(titles(delivered, 'a')).toEqual(['soon', 'next', 'arrived']);
        expect(titles(delivered, 'b')).toEqual(['soon']);
        expect(delivered.find(p => p.device === 'b')!.at).toBeGreaterThan(delivered.find(p => p.device === 'a')!.at);
    });

    // A subscription the push service says is gone gets nothing more, and doesn't stop the others.
    it.each([404, 410])('drops a rider whose subscription is gone (%i)', async gone => {
        await add(storage, 'a', NOW);
        await add(storage, 'b', NOW);
        const { pushed } = await run(storage, {}, { status: p => (p.device === 'a' ? gone : 201) });
        expect(titles(pushed, 'a')).toEqual(['soon']);
        expect(titles(pushed, 'b')).toEqual(['soon', 'next', 'arrived']);
    });

    // A push service that refuses the subscription for good (bad keys, payload) gets nothing more.
    it('drops a rider the push service refuses for good', async () => {
        await add(storage, 'a', NOW);
        const { pushed } = await run(storage, {}, { status: () => 403 });
        expect(titles(pushed)).toEqual(['soon']);
        expect(storage.data.size).toBe(0);
    });

    // A push service that keeps refusing costs a few retries, then that alert is given up and the next ones still go.
    it('gives up an alert the push service keeps refusing, and goes on with the next', async () => {
        await add(storage, 'a', NOW);
        const { pushed, delivered } = await run(storage, {}, { status: p => (p.title === 'soon' ? 503 : 201) });
        expect(titles(pushed).filter(title => title === 'soon')).toHaveLength(1 + RIDE_PUSH.MAX_PUSH_RETRIES);
        expect(titles(delivered)).toEqual(['next', 'arrived']);
    });

    // The user ending the trip while the alarm waits on its read must stop the alert it was about to send.
    it('sends nothing to a rider removed while the alarm read the trip', async () => {
        await add(storage, 'a', NOW + 8 * MIN);
        const { pushed } = await run(storage, {}, { onRead: async () => { await handleRequest(storage, { action: 'remove', endpoint: endpoint('a') }, NOW + 8 * MIN, unlimited); } });
        expect(pushed).toEqual([]);
        expect(storage.data.size).toBe(0);
    });

    // A push the service didn't take is sent again, and the rider doesn't move past it meanwhile.
    it.each([429, 503, 0])('retries a push the service didn\'t take (%i) until it does', async refused => {
        await add(storage, 'a', NOW);
        let refusals = 2;
        const { pushed, delivered } = await run(storage, {}, { status: p => (p.title === 'soon' && refusals-- > 0 ? refused : 201) });
        expect(titles(pushed)).toEqual(['soon', 'soon', 'soon', 'next', 'arrived']);
        expect(titles(delivered)).toEqual(['soon', 'next', 'arrived']);
        expect(pushed[1].at - pushed[0].at).toBeCloseTo(RIDE_PUSH.RETRY_INTERVAL_S / 60);
    });

    // A trip id the API says doesn't exist costs two reads.
    it('gives up a trip the API never knew after two reads', async () => {
        await add(storage, 'a', NOW);
        const { pushed, reads } = await run(storage, {}, { missing: true });
        expect(pushed).toEqual([]);
        expect(reads).toHaveLength(RIDE_PUSH.MAX_MISSING_UNSEEN);
        expect(storage.data.size).toBe(0);
    });

    // Two failed reads before the trip ever answered say nothing about it: the boarding alert still goes.
    it('keeps a trip whose first reads fail', async () => {
        await add(storage, 'a', NOW);
        const { delivered } = await run(storage, { failing: [[-MIN, 6 * MIN]] });
        expect(titles(delivered)).toEqual(['soon', 'next', 'arrived']);
    });

    // An outage gives up nobody before the hour is up, however often a rider waiting to board looks.
    it('keeps every rider through an outage shorter than the give-up time', async () => {
        // The trip runs 10 min late; the outage starts after its timetable time, so the boarding rider keeps looking every 30 s.
        await add(storage, 'a', NOW, { board: { ...BOARD, leadMin: 2 }, exitSequence: null });
        await add(storage, 'b', NOW + 13 * MIN, { board: null });
        const { delivered, reads } = await run(storage, { delayMin: 10, failing: [[13 * MIN, 40 * MIN]] });
        expect(reads.filter(at => at >= NOW + 13 * MIN && at < NOW + 40 * MIN).length).toBeGreaterThan(20);
        expect(titles(delivered, 'b')).toEqual(['arrived']);
    });

    // A trip that answered once and then keeps failing backs off, and is given up after an hour of failing.
    it('backs off failed reads up to the limit and gives the trip up after the give-up time', async () => {
        await add(storage, 'a', NOW + 13 * MIN, { board: null });
        const { reads } = await run(storage, { failing: [[14 * MIN, 300 * MIN]] });
        const failed = reads.filter(at => at >= NOW + 14 * MIN);
        const gaps = failed.slice(1).map((at, i) => (at - failed[i]) / 1000);
        expect(gaps).toEqual([...gaps].sort((a, b) => a - b));
        expect(Math.max(...gaps)).toBe(RIDE_PUSH.MAX_RETRY_INTERVAL_S);
        const failingFor = failed.at(-1)! - failed[0];
        expect(failingFor).toBeGreaterThanOrEqual(RIDE_PUSH.GIVE_UP_AFTER_MS);
        expect(failingFor).toBeLessThan(RIDE_PUSH.GIVE_UP_AFTER_MS + RIDE_PUSH.MAX_RETRY_INTERVAL_S * 1000);
        expect(storage.data.size).toBe(0);
    });

    // Failed reads around the boarding alert must not push it past the departure.
    it('still sends a boarding alert on time while reads fail', async () => {
        await add(storage, 'a', NOW);
        const { delivered } = await run(storage, { failing: [[3 * MIN, 11 * MIN]] }, { untilMin: 11 });
        expect(titles(delivered)).toEqual(['soon']);
        expect(delivered[0].at).toBeLessThanOrEqual(12 - BOARD.leadMin! + RIDE_PUSH.MIN_CHECK_INTERVAL_MS / MIN);
    });

    // The alarm's outcome for the old registration must not overwrite the new one: the new one still gets its own alert.
    it('keeps a registration that replaced the rider while the alarm ran', async () => {
        await add(storage, 'a', NOW);
        let replaced = false;
        const { delivered } = await run(storage, {}, {
            untilMin: 11,
            onPush: async at => {
                if (replaced) return;
                replaced = true;
                await add(storage, 'a', at + 1, { board: { ...BOARD, leadMin: 2 } });
            },
        });
        expect(titles(delivered)).toEqual(['soon', 'soon']);
        expect(delivered[1].at).toBeGreaterThanOrEqual(12 - 2 - 0.5);
        expect(await storage.get<Rider>(`rider:${endpoint('a')}`)).toMatchObject({ phase: 'board', board: { leadMin: 2 } });
    });

    // A vehicle that left the feed while reads still answer ends the exit watch; it doesn't wait out the failure limit.
    it('ends the exit watch once a live vehicle has vanished from the feed', async () => {
        await add(storage, 'a', NOW + 13 * MIN, { board: null });
        const { reads } = await run(storage, { vanishAt: 15 * MIN });
        expect((reads.at(-1)! - NOW) / MIN).toBeLessThan(15 + RIDE_PUSH.LOST_MS / MIN + 2);
        expect(storage.data.size).toBe(0);
    });

    it('reports a cancelled trip once and forgets the rider', async () => {
        await add(storage, 'a', NOW);
        const { delivered } = await run(storage, { cancelAt: 2 * MIN });
        expect(titles(delivered)).toEqual(['cancelled']);
        expect(storage.data.size).toBe(0);
    });

    // A rider is kept until well after the departure, then dropped even when the trip never reports arriving.
    it('drops a rider when it expires', async () => {
        await add(storage, 'a', NOW + 13 * MIN, { board: null });
        await run(storage, { stallAt: 15 * MIN }, { untilMin: 300 });
        expect(storage.data.size).toBe(0);
    });

    describe('on a full trip', () => {
        const from = (address: string): QuotaPort => async () => ({ isAllowed: true, address });
        const devices = async () => [...(await storage.list({ prefix: 'rider:' })).keys()].map(deviceOf);
        const fill = async (addressOf: (i: number) => string) => {
            for (let i = 0; i < RIDE_PUSH.MAX_RIDERS; i++) await add(storage, `d${i}`, NOW + i, {}, from(addressOf(i)));
        };

        it('makes room from the address holding the most places, for each new rider', async () => {
            await fill(i => (i === 0 ? 'early' : 'shared'));
            for (const rider of ['a', 'b', 'c']) expect(await add(storage, rider, NOW + MIN, {}, from(rider))).toBe(204);
            const left = await devices();
            expect(left).toHaveLength(RIDE_PUSH.MAX_RIDERS);
            expect(left).toEqual(expect.arrayContaining(['a', 'b', 'c', 'd0', 'd1']));
            expect(left).not.toEqual(expect.arrayContaining([`d${RIDE_PUSH.MAX_RIDERS - 1}`]));
            expect(await add(storage, 'more', NOW + MIN, {}, from('shared'))).toBe(409);
        });

        // Told so, the app alerts by itself; a rider dropped later would never know.
        it('turns a newcomer away when no address holds more than its share', async () => {
            await fill(i => `ip${i}`);
            expect(await add(storage, 'extra', NOW + MIN, {}, from('other'))).toBe(409);
            expect(await devices()).not.toContain('extra');
        });

        it('does not count a rider who registers again as the last to join', async () => {
            await fill(() => 'shared');
            expect(await add(storage, 'd0', NOW + MIN, { exitSequence: 5 })).toBe(204);
            await add(storage, 'a', NOW + 2 * MIN, {}, from('other'));
            const left = await devices();
            expect(left).toContain('d0');
            expect(left).not.toContain(`d${RIDE_PUSH.MAX_RIDERS - 1}`);
        });
    });

    // Free renewals must not keep a trip read for longer than the registration that was counted.
    it('ends a rider\'s watch on time however often they register again', async () => {
        await add(storage, 'a', NOW, { board: null });
        await add(storage, 'a', NOW + 3 * 60 * MIN, { board: null, exitSequence: 5 });
        const { reads } = await run(storage, { timetableOnly: true }, { untilMin: 24 * 60 });
        expect(Math.max(...reads)).toBeLessThanOrEqual(NOW + TRIP_RULES.MAX_AGE_MS);
        expect(storage.data.size).toBe(0);
    });

    it('counts registering again for a later departure as new', async () => {
        const spent: QuotaPort = async () => ({ isAllowed: false });
        await add(storage, 'a', NOW);
        expect(await add(storage, 'a', NOW, { board: { ...BOARD, scheduledMs: scheduledAt(2) } }, spent)).toBe(204);
        expect(await add(storage, 'a', NOW, { board: { ...BOARD, scheduledMs: scheduledAt(5) } }, spent)).toBe(429);
    });

    it('refuses a new rider past the address\'s quota, storing nothing, but lets one on the trip register again', async () => {
        const spent: QuotaPort = async () => ({ isAllowed: false });
        expect(await add(storage, 'a', NOW, {}, spent)).toBe(429);
        expect(storage.data.size).toBe(0);
        expect(storage.alarm).toBeNull();
        await add(storage, 'a', NOW);
        expect(await add(storage, 'a', NOW, {}, spent)).toBe(204);
    });

    it('forgets the trip once its last rider is removed', async () => {
        await add(storage, 'a', NOW);
        await handleRequest(storage, { action: 'remove', endpoint: endpoint('a') }, NOW, unlimited);
        const { pushed } = await run(storage, {});
        expect(pushed).toEqual([]);
        expect(storage.data.size).toBe(0);
    });

    it('reads the trip at most once per near interval however often riders are added', async () => {
        await add(storage, 'a', NOW, { board: null });
        await run(storage, {}, { untilMin: 0 });
        await add(storage, 'b', NOW + 1000, { board: null });
        expect(storage.alarm).toBe(NOW + RIDE_PUSH.NEAR_INTERVAL_S * 1000);
    });
});
