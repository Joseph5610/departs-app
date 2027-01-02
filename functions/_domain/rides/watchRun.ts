import { RIDE_PROTOCOL, TRIP_RULES, tripNotificationTag } from '../../../shared/rides';
import { RIDE_PUSH } from '../../_core/config';
import { admit, type PushPort, type QuotaPort, type WatchStorage } from '../../_core/push/watch';
import { declarativePush, type PushTarget } from '../../_core/push/webPush';
import type { AppVehicleDetail } from '../../_core/types';
import { minutesUntilDeparture } from './departureAlert';
import { currentStop, observe } from './observation';
import { firstCheckAt, initialPhase, isWatchingExit, riderStep, timingOf, type RiderPhase, type TripAlert, type WatchBoard } from './tripWatch';

/** The trip watched; its detail is read by trip alone, the API finds the vehicle running it. */
export interface RideTrip {
    city: string;
    tripId: string;
}

/** The notification a rider gets for each alert they asked for, already in their language; `soon` carries `RIDE_PROTOCOL.MINUTES_TOKEN`. */
export type RideTexts = Partial<Record<TripAlert, { title: string; body: string }>>;

export interface Rider {
    subscription: PushTarget;
    /** Null: no exit alert (a trip ridden to its end). */
    exitSequence: number | null;
    board: WatchBoard | null;
    texts: RideTexts;
    /** The app page the notification opens: the trip, on the origin the rider registered from. */
    navigate: string;
    phase: RiderPhase;
    /** When this registration was stored, so an alarm can tell the rider was replaced while it ran. */
    registeredAt: number;
    /** When the device first registered on the trip; registering again keeps it. Absent on riders stored before it was kept. */
    joinedAt?: number;
    /** The hash the rider's address was counted under (`QuotaAnswer`). */
    address?: string;
    /** Times the alert now due was refused by the push service for a while. */
    pushRetries?: number;
    expiresAt: number;
}

/**
 * `add` adds or replaces a device's rider, starting afresh, `ip` (the caller's address, never stored here; absent from a
 * Pages deployment older than the quota) counting a new one against the daily quota; `remove` drops it. Both come from
 * `/api/[city]/ride`, which validated them.
 */
export type RideWatchRequest =
    | { action: 'add'; trip: RideTrip; ip?: string | null; rider: Omit<Rider, 'phase' | 'registeredAt' | 'joinedAt' | 'address' | 'expiresAt'> }
    | { action: 'remove'; endpoint: string };

/** How the trip's detail reads went, kept as one key so an alarm writes it once. */
interface ReadHistory {
    /** Failed reads in a row, and since when they fail. */
    failures: number;
    failingSince?: number;
    /** Reads in a row the API knew no such trip. */
    missing: number;
    /** A read ever succeeded. */
    seen?: true;
    /** Last time the vehicle had a live position. */
    liveAt?: number;
}

/**
 * The watch's outside world: the trip's detail (null when the read failed, `missing` when the API knows no such trip)
 * and a push.
 */
export interface WatchPorts {
    readDetail: (trip: RideTrip) => Promise<AppVehicleDetail | null | 'missing'>;
    push: PushPort;
}

/** An alert's push, tagged per trip, so one trip's alerts replace each other only. */
const ridePayload = (rider: Rider, alert: TripAlert, tripId: string, minutes: number): string | null => {
    const text = rider.texts[alert];
    if (!text) return null;
    const fill = (value: string) => value.replaceAll(RIDE_PROTOCOL.MINUTES_TOKEN, String(minutes));
    const tag = alert === 'soon' || alert === 'cancelled' ? RIDE_PROTOCOL.BOARD_TAG : RIDE_PROTOCOL.EXIT_TAG;
    return declarativePush({ title: fill(text.title), body: fill(text.body), ...RIDE_PUSH.ALERT_OPTIONS[alert], navigate: rider.navigate, tag: tripNotificationTag(tag, tripId) });
};

const RIDER_PREFIX = 'rider:';
const riderKey = (endpoint: string) => `${RIDER_PREFIX}${endpoint}`;

const joinedAtOf = (rider: Rider): number => rider.joinedAt ?? rider.registeredAt;

/** A rider is dropped `MAX_AGE_MS` after their departure, or after joining when already aboard: registering again must not extend it. */
const expiryOf = (rider: Pick<Rider, 'board'>, joinedAt: number): number => Math.max(joinedAt, rider.board?.scheduledMs ?? 0) + TRIP_RULES.MAX_AGE_MS;

/**
 * Who makes room for a newcomer from `address` on a full trip: the last to join from the address holding the most
 * places, if it holds more than the newcomer's would. Undefined when places are shared evenly: then the trip is full.
 */
const riderToDrop = (riders: ReadonlyMap<string, Rider>, address: string | undefined): string | undefined => {
    const byAddress = new Map<string, [string, Rider][]>();
    for (const entry of riders) {
        const held = entry[1].address;
        if (held === undefined) continue;
        const places = byAddress.get(held);
        if (places) places.push(entry);
        else byAddress.set(held, [entry]);
    }
    const own = (address === undefined ? undefined : byAddress.get(address))?.length ?? 0;
    const most = [...byAddress.values()].reduce<[string, Rider][]>((a, b) => (b.length > a.length ? b : a), []);
    if (most.length <= own + 1) return undefined;
    return most.reduce((last, entry) => (joinedAtOf(entry[1]) >= joinedAtOf(last[1]) ? entry : last))[0];
};

/** Handles a validated request; answers the HTTP status (429: this address added its fill of new trips today, 409: the trip is full). */
export const handleRequest = async (storage: WatchStorage, command: RideWatchRequest, now: number, takeQuota: QuotaPort): Promise<number> => {
    if (command.action === 'remove') {
        await storage.delete(riderKey(command.endpoint));
        return 204;
    }
    const key = riderKey(command.rider.subscription.endpoint);
    const known = await storage.get<Rider>(key);
    // A registration that would outlive the one it replaces counts as new, or renewing would keep a watch alive for free.
    const isRenewal = known !== undefined && known.expiresAt >= now && expiryOf(command.rider, joinedAtOf(known)) <= known.expiresAt;
    const { isAllowed, address } = await admit(isRenewal, command.ip, takeQuota);
    if (!isAllowed) return 429;
    const riders = await storage.list<Rider>({ prefix: RIDER_PREFIX });
    const stored = riders.get(key);
    const previous = stored && stored.expiresAt >= now ? stored : undefined;
    if (!stored && riders.size >= RIDE_PUSH.MAX_RIDERS) {
        const dropped = riderToDrop(riders, address);
        if (!dropped) return 409;
        await storage.delete(dropped);
    }
    if (!(await storage.get<RideTrip>('trip'))) await storage.put<RideTrip>('trip', command.trip);
    const phase = initialPhase(command.rider);
    const joinedAt = previous ? joinedAtOf(previous) : now;
    await storage.put<Rider>(key, { ...command.rider, phase, registeredAt: now, joinedAt, address: address ?? previous?.address, expiresAt: expiryOf(command.rider, joinedAt) });
    // However often riders are added, the trip is read at most once per near interval.
    const lastRun = (await storage.get<number>('ranAt')) ?? 0;
    const due = Math.max(firstCheckAt({ ...command.rider, phase }, now), lastRun + RIDE_PUSH.NEAR_INTERVAL_S * 1000);
    const alarm = await storage.getAlarm();
    if (alarm === null || alarm > due) await storage.setAlarm(due);
    return 204;
};

/**
 * One alarm of a trip's watch: reads the trip's detail and pushes each rider's boarding alert (`soon`, or `cancelled`)
 * once inside its lead, then `next` and `arrived` before their exit, and sleeps until the soonest rider needs another
 * look. Without a detail the boarding alerts still go on the timetable; failed reads back off. With no riders left it
 * forgets the trip.
 */
export const runAlarm = async (storage: WatchStorage, ports: WatchPorts, now: number): Promise<void> => {
    const trip = await storage.get<RideTrip>('trip');
    const riders = await storage.list<Rider>({ prefix: RIDER_PREFIX });
    for (const [key, rider] of riders) {
        if (rider.expiresAt >= now) continue;
        riders.delete(key);
        await storage.delete(key);
    }
    if (!trip || riders.size === 0) return finish(storage, now);
    await storage.put('ranAt', now);

    const read = await ports.readDetail(trip);
    const observation = observe(read === 'missing' ? null : read);
    const isFailed = observation.kind === 'failed';
    const previous = (await storage.get<ReadHistory>('reads')) ?? { failures: 0, missing: 0 };
    const reads: ReadHistory = {
        failures: isFailed ? previous.failures + 1 : 0,
        missing: read === 'missing' ? previous.missing + 1 : 0,
        failingSince: isFailed ? previous.failingSince ?? now : undefined,
        seen: previous.seen || !isFailed || undefined,
        liveAt: currentStop(observation) !== null ? now : previous.liveAt,
    };
    await storage.put('reads', reads);
    const { failures, missing, failingSince, liveAt } = reads;
    // A vehicle that was live and vanished (it finished, or left the feed) ends the exit watches of those aboard; a failed read is no proof.
    const isLost = !isFailed && liveAt !== undefined && now - liveAt > RIDE_PUSH.LOST_MS && currentStop(observation) === null;
    // Given up after an hour of failing, or at once for a trip the API says doesn't exist and never answered for.
    const isGivenUp = (failingSince !== undefined && now - failingSince >= RIDE_PUSH.GIVE_UP_AFTER_MS)
        || (!reads.seen && missing >= RIDE_PUSH.MAX_MISSING_UNSEEN);
    const backoffAt = now + Math.min(RIDE_PUSH.RETRY_INTERVAL_S * 2 ** Math.min(Math.max(failures - 1, 0), 4), RIDE_PUSH.MAX_RETRY_INTERVAL_S) * 1000;

    let next = Number.POSITIVE_INFINITY;
    for (const [key, rider] of riders) {
        const step = riderStep(rider, observation, now);
        let outcome: 'sent' | 'gone' | 'refused' | 'replaced' = 'sent';
        for (const alert of step.send) {
            const payload = ridePayload(rider, alert, trip.tripId, rider.board ? minutesUntilDeparture(observation, timingOf(rider.board), now) : 0);
            if (!payload) continue;
            // Removed or replaced by the device while this alarm waited on a read or an earlier push: nothing more for this registration.
            if ((await storage.get<Rider>(key))?.registeredAt !== rider.registeredAt) {
                outcome = 'replaced';
                break;
            }
            const status = await ports.push(rider.subscription, payload);
            console.log(JSON.stringify({ push: alert, trip: trip.tripId, status }));
            if (status >= 200 && status < 300) continue;
            outcome = status === 0 || status === 429 || status >= 500 ? 'refused' : 'gone';
            break;
        }
        // A trip that keeps failing (or was never found) is given up for everyone; a vanished vehicle ends the exit watches.
        const isStranded = isGivenUp || (isWatchingExit(step.phase) && isLost);
        const stored = await storage.get<Rider>(key);
        // Removed, or replaced by the device meanwhile: the new registration keeps its own phase and schedule.
        if (!stored || outcome === 'replaced' || stored.registeredAt !== rider.registeredAt) continue;
        const retries = stored.pushRetries ?? 0;
        // Refused for a while: the phase stays, so the next alarm sends the alert again, a few times at most.
        const isRetried = outcome === 'refused' && retries < RIDE_PUSH.MAX_PUSH_RETRIES;
        if (outcome === 'gone' || isStranded || (step.phase === 'done' && !isRetried)) await storage.delete(key);
        else if (isRetried) {
            await storage.put<Rider>(key, { ...stored, pushRetries: retries + 1 });
            next = Math.min(next, now + RIDE_PUSH.RETRY_INTERVAL_S * 1000);
        } else {
            if (step.phase !== rider.phase || retries > 0) await storage.put<Rider>(key, { ...stored, phase: step.phase, pushRetries: 0 });
            // After a failed read the trip is retried later each time, but never past a boarding alert still to go.
            const at = isFailed && step.phase !== 'remind' && step.nextAt !== null ? Math.max(step.nextAt, backoffAt) : step.nextAt;
            if (at !== null) next = Math.min(next, at);
        }
    }
    await finish(storage, now, next);
};

/**
 * Sleeps until `next`, or sooner when a rider added while the alarm ran asked for it; forgets the trip once no rider
 * is left, read afresh, as one may have registered meanwhile.
 */
const finish = async (storage: WatchStorage, now: number, next = Number.POSITIVE_INFINITY): Promise<void> => {
    const riders = await storage.list<Rider>({ prefix: RIDER_PREFIX });
    if (riders.size === 0) return storage.deleteAll();
    const pending = await storage.getAlarm();
    let due = Number.isFinite(next) ? next : now + RIDE_PUSH.FAR_INTERVAL_S * 1000;
    if (pending !== null && pending > now) due = Math.min(due, pending);
    await storage.setAlarm(Math.max(due, now));
};
