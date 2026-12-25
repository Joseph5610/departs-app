import type * as GtfsRt from '../../../_core/gtfsRtTypes';
import type { AssignedVehicle, MappingSchedule, VehicleMapping } from '../../gtfs/index/VehicleIndex';
import { dayBit, isWaitingToStart, isWithinMatchWindow, operatesOnDay, type Schedule, type ScheduleTrip } from '../../../_feeds/gtfs/schedule';
import { GTFS_CONFIG } from '../../../_feeds/gtfs/config';
import { DAY_MINS, type LocalClock } from '../../../_core/utils/time';
import { DAY_S, wrapDaySeconds } from '../../../../shared/time';
import { KORDIS_CONFIG } from '../../../_feeds/kordis/config';

interface TripClaim {
    label: string;
    /** The entity's position in the feed. */
    index: number;
    tripId: string;
    /** The readings of the entity's raw id naming this trip, as bits: bit 0 the id itself, bit k the k-th older export. */
    readings: number;
    gapMins: number;
}

/**
 * KORDIS quirks: a vehicle appears once per calendar variant of its run, the trip ids may be those of an
 * older timetable export, and the feed carries entries for vehicles that are not in service.
 */
export class KordisVehicleMapping implements VehicleMapping {
    /** License plates starting with `dpmb` mark feed entries that are not real vehicles. */
    private isInvalidDpmbVehicle(entity: GtfsRt.IFeedEntity): boolean {
        const lp = entity.vehicle?.vehicle?.licensePlate;
        return !!lp && lp.trim().toLowerCase().startsWith('dpmb');
    }

    isRelevant(entity: GtfsRt.IFeedEntity): boolean {
        return !this.isInvalidDpmbVehicle(entity);
    }

    /**
     * Trip ids a raw feed id may stand for in the current export: itself, and the trip its run maps
     * to in each older numbering, newest first. Ids are recycled across exports, so several can be
     * valid at once and the choice is left to `assignAll`. An alias of null marks a dropped trip.
     */
    tripCandidates(entity: GtfsRt.IFeedEntity, mappingSchedule: MappingSchedule): string[] {
        const candidates: string[] = [];
        this.forEachReading(entity, mappingSchedule, (tripId) => candidates.push(tripId));
        return candidates;
    }

    /**
     * Visits each trip within its match window that a reading of the entity's raw id names, once, with
     * the readings naming it as bits (bit 0 the id itself, bit k the k-th older export).
     */
    private forEachReading(entity: GtfsRt.IFeedEntity, { schedule, tripAliases, clock }: MappingSchedule, visit: (tripId: string, readings: number) => void): void {
        const rawTripId = entity.vehicle?.trip?.tripId;
        if (!rawTripId) return;

        const named: Array<string | undefined> = [rawTripId];
        for (const aliases of tripAliases) {
            const alias = aliases.get(rawTripId);
            if (alias === null) return;
            named.push(alias);
        }
        for (let reading = 0; reading < named.length; reading++) {
            const tripId = named[reading];
            if (!tripId || named.indexOf(tripId) < reading) continue;
            const trip = schedule.trips[tripId];
            if (!trip || !isWithinMatchWindow(trip, clock.mins)) continue;

            let readings = 1 << reading;
            for (let later = reading + 1; later < named.length; later++) {
                if (named[later] === tripId) readings |= 1 << later;
            }
            visit(tripId, readings);
        }
    }

    /** KORDIS pads its stop ids ("U01611Z01"); the timetable writes them unpadded ("U1611Z1"). */
    stopId(entity: GtfsRt.IFeedEntity): string | undefined {
        return entity.vehicle?.stopId?.replace(/U0*(\d+)/i, 'U$1').replace(/Z0*(\d+)/i, 'Z$1');
    }

    label(entity: GtfsRt.IFeedEntity): string | undefined {
        const vp = entity.vehicle;
        return vp?.vehicle?.label || vp?.vehicle?.licensePlate || vp?.vehicle?.id || entity.id || undefined;
    }

    /** At its origin, waiting for a departure that has not come yet. */
    isBeforeTrack(tripId: string, { schedule, clock }: MappingSchedule): boolean {
        const window = schedule.trips[tripId];
        if (!window) return false;

        return isWaitingToStart(wrapDaySeconds(((window[0] % DAY_MINS) - (clock.mins % DAY_MINS)) * 60) / 60);
    }

    /**
     * Picks one trip per vehicle such that no trip is served by two vehicles.
     *
     * The whole feed is on one export numbering, which can lag several exports behind. Once the vote on it is
     * decisive no other reading counts, however well its trip fits the clock: it is a recycled id. Until then
     * claims are granted strongest first - running now, then the leading reading, then nearest window - and a
     * vehicle whose best reading is taken falls back to its next one.
     */
    assignAll(entities: GtfsRt.IFeedEntity[], mappingSchedule: MappingSchedule) {
        const { schedule, clock } = mappingSchedule;

        // Grouped by vehicle first, then by the order the feed lists them: equally strong claims are
        // decided by this order, so it has to be the same one every time.
        const byVehicle = new Map<string, number[]>();
        const nowMs = Date.now();
        for (let i = 0; i < entities.length; i++) {
            const vp = entities[i].vehicle;
            if (!vp) continue;

            const lastUpdate = vp.timestamp ? Number(vp.timestamp) * 1000 : nowMs;
            if (nowMs - lastUpdate > GTFS_CONFIG.VEHICLES_STALE_THRESHOLD_MS) continue;

            const label = this.label(entities[i]);
            if (!label) continue;

            const group = byVehicle.get(label);
            if (group) group.push(i);
            else byVehicle.set(label, [i]);
        }

        const claims: TripClaim[] = [];
        for (const [label, group] of sortedByLabel(byVehicle)) {
            for (const index of group) {
                this.forEachReading(entities[index], mappingSchedule, (tripId, readings) => claims.push({
                    label,
                    index,
                    tripId,
                    readings,
                    gapMins: windowGap(schedule, tripId, clock),
                }));
            }
        }

        const { preferred, decisive, agreement } = this.feedReading(claims, 1 + mappingSchedule.tripAliases.length, schedule);
        const eligible = decisive
            ? claims.filter((claim) => isReading(claim, preferred))
            : this.withoutFallbacks(withoutOutvoted(claims), entities, mappingSchedule, preferred);
        const order = claimOrder(eligible, preferred);

        const claimOf: Array<TripClaim | undefined> = new Array(entities.length);
        const takenVehicles = new Set<string>();
        const takenTrips = new Set<string>();
        for (let k = 0; k < order.length; k++) {
            const claim = eligible[order[k]];
            if (takenVehicles.has(claim.label) || takenTrips.has(claim.tripId)) continue;
            takenVehicles.add(claim.label);
            takenTrips.add(claim.tripId);
            claimOf[claim.index] = claim;
        }

        // Strength decided the claims; the answer keeps the feed's own order.
        const assigned: AssignedVehicle[] = [];
        for (let i = 0; i < entities.length; i++) {
            const claim = claimOf[i];
            if (claim) assigned.push({ entity: entities[i], tripId: claim.tripId, confirmed: isReading(claim, preferred) && agreement.get(claim.label) === true });
        }
        return assigned;
    }

    /**
     * At least `MIN_IN_STEP_SHARE` of the vehicles are confirmed by their own ids or drive a trip running now, about to
     * start or just ended. Before the morning peak many wait for trips further ahead, so the clock alone cannot tell.
     */
    isInStep(assigned: readonly AssignedVehicle[], { schedule, clock }: MappingSchedule): boolean {
        if (assigned.length < KORDIS_CONFIG.MIN_IN_STEP_VEHICLES) return true;
        let inStep = 0;
        for (const { tripId, confirmed } of assigned) {
            const window = schedule.trips[tripId];
            if (confirmed || (window && (isNearWindow(window, clock.mins) || isNearWindow(window, clock.mins + DAY_MINS)))) inStep++;
        }
        return inStep >= assigned.length * KORDIS_CONFIG.MIN_IN_STEP_SHARE;
    }

    /**
     * Which numbering the feed is on right now (0 its own ids, k the k-th older export), voted by entities
     * where only one reading is running.
     *
     * KORDIS sometimes broadcasts the current export's ids and sometimes lags one or more exports behind;
     * when several readings of an id run at once, the feed-wide majority decides which one it means. A tie
     * goes to the newer numbering. `decisive` when the winner holds a majority of the votes and the
     * vehicles' own ids agree in it: an export next to a missing one can win the votes, never the agreement.
     */
    private feedReading(claims: TripClaim[], readingCount: number, schedule: Schedule): { preferred: number; decisive: boolean; agreement: Map<string, boolean> } {
        const running = new Map<number, number>();
        for (const claim of claims) {
            if (claim.gapMins === 0) running.set(claim.index, (running.get(claim.index) ?? 0) | claim.readings);
        }
        const votes = new Array<number>(readingCount).fill(0);
        for (const readings of running.values()) {
            if ((readings & (readings - 1)) === 0) votes[31 - Math.clz32(readings)]++;
        }
        let preferred = 0;
        let total = 0;
        for (let reading = 0; reading < readingCount; reading++) {
            total += votes[reading];
            if (votes[reading] > votes[preferred]) preferred = reading;
        }
        const agreement = vehicleAgreement(claims.filter((claim) => isReading(claim, preferred)), schedule);
        const decisive = total > 0 && votes[preferred] > total * KORDIS_CONFIG.DECISIVE_FEED_READING_SHARE
            && mostAgree(agreement);
        return { preferred, decisive, agreement };
    }

    /**
     * Drops an entity's claims on its other readings when the reading the feed is on names a trip outside the
     * match window: that vehicle is not in service, and moving it onto another numbering's trip would show it on
     * a trip it is not driving. A running other reading stays, as it always outranks a far one.
     */
    private withoutFallbacks(claims: TripClaim[], entities: GtfsRt.IFeedEntity[], { tripAliases }: MappingSchedule, preferred: number): TripClaim[] {
        const hasPreferred = new Set<number>();
        for (const claim of claims) if (isReading(claim, preferred)) hasPreferred.add(claim.index);
        return claims.filter((claim) => {
            if (isReading(claim, preferred) || claim.gapMins === 0 || hasPreferred.has(claim.index)) return true;
            const rawTripId = entities[claim.index].vehicle?.trip?.tripId;
            if (!rawTripId) return true;
            if (preferred === 0) return false;
            const alias = tripAliases[preferred - 1].get(rawTripId);
            return !alias || alias === rawTripId;
        });
    }
}

/** Minutes between now and the trip's nearest run, today's or yesterday's past midnight: 0 while running, Infinity if it runs on neither day. */
function windowGap(schedule: Schedule, tripId: string, clock: LocalClock): number {
    const window = schedule.trips[tripId];
    if (!window) return Infinity;
    return Math.min(
        gapOnDay(window, dayBit(schedule, clock.date), clock.mins),
        gapOnDay(window, dayBit(schedule, clock.previousDate), clock.mins + DAY_MINS),
    );
}

/** The gap to the window of one service day; a day the schedule does not cover rules no trip out. */
function gapOnDay(window: ScheduleTrip, bit: number, mins: number): number {
    if (bit && !operatesOnDay(window, bit)) return Infinity;
    if (mins < window[0]) return window[0] - mins;
    if (mins > window[1]) return mins - window[1];
    return 0;
}

/**
 * Vehicles in numeric order where their ids are numbers, then the rest as the feed lists them.
 *
 * Equally strong claims are decided by this order, and numbered vehicles come first because that is
 * the order the board has always resolved them in.
 */
function sortedByLabel(byVehicle: Map<string, number[]>): Array<[string, number[]]> {
    const numeric: Array<[string, number[]]> = [];
    const rest: Array<[string, number[]]> = [];
    for (const entry of byVehicle) {
        (/^\d+$/.test(entry[0]) ? numeric : rest).push(entry);
    }
    numeric.sort((a, b) => Number(a[0]) - Number(b[0]));
    return [...numeric, ...rest];
}

/** For each vehicle with several claims, whether they are all on one run: the same route at the same times, on whichever days. */
function vehicleAgreement(claims: TripClaim[], { trips }: Schedule): Map<string, boolean> {
    const firstTrip = new Map<string, ScheduleTrip>();
    const agreement = new Map<string, boolean>();
    for (const { label, tripId } of claims) {
        const trip = trips[tripId];
        const first = firstTrip.get(label);
        if (!first) {
            firstTrip.set(label, trip);
            continue;
        }
        const same = trip[3] === first[3] && trip[0] === first[0] && trip[1] === first[1];
        agreement.set(label, same && agreement.get(label) !== false);
    }
    return agreement;
}

/** At least half of the vehicles agree; none to judge counts as agreeing. */
function mostAgree(agreement: ReadonlyMap<string, boolean>): boolean {
    let agreeing = 0;
    for (const agrees of agreement.values()) if (agrees) agreeing++;
    return agreeing * 2 >= agreement.size;
}

/**
 * Keeps only a vehicle's claims on the trip most of its entities name, where at least two agree.
 *
 * A vehicle's entities are calendar variants of one run, so the true trip is the one several of them read to;
 * a trip named by one entity alone is a recycled id landing on an unrelated run, however much nearer its window is.
 */
function withoutOutvoted(claims: TripClaim[]): TripClaim[] {
    const support = new Map<string, number>();
    for (const claim of claims) {
        const key = `${claim.label}\n${claim.tripId}`;
        support.set(key, (support.get(key) ?? 0) + 1);
    }
    const best = new Map<string, number>();
    for (const [key, count] of support) {
        const label = key.slice(0, key.indexOf('\n'));
        if (count > (best.get(label) ?? 0)) best.set(label, count);
    }
    return claims.filter((claim) => {
        const top = best.get(claim.label) ?? 0;
        return top < 2 || support.get(`${claim.label}\n${claim.tripId}`) === top;
    });
}

/** Whether `mins` falls in the trip's window, up to `IN_STEP_START_AHEAD_MINS` before it or `IN_STEP_END_GRACE_MINS` past it. */
function isNearWindow(window: ScheduleTrip, mins: number): boolean {
    return mins >= window[0] - KORDIS_CONFIG.IN_STEP_START_AHEAD_MINS && mins <= window[1] + KORDIS_CONFIG.IN_STEP_END_GRACE_MINS;
}

/** Whether the claim's trip is the one `reading` of the entity's raw id names. */
function isReading(claim: TripClaim, reading: number): boolean {
    return (claim.readings & (1 << reading)) !== 0;
}

/** Longest gap a claim's sort key tells apart, past any GTFS service day; longer ones (and Infinity) tie. */
const MAX_KEYED_GAP_SECS = 3 * DAY_S;

/**
 * Claim indexes strongest first: running now, then the reading the feed is on, then nearest window,
 * ties kept in claim order. One numeric key per claim sorted natively, since a comparator sort over every
 * claim was the costliest step of a fleet build.
 */
function claimOrder(claims: TripClaim[], preferred: number): Uint32Array {
    const count = claims.length;
    const keys = new Float64Array(count);
    for (let i = 0; i < count; i++) {
        const { gapMins } = claims[i];
        const isPreferred = isReading(claims[i], preferred);
        // Gaps are whole seconds: windows are whole minutes and the clock whole seconds.
        const gap = Math.min(Math.round(gapMins * 60), MAX_KEYED_GAP_SECS + 1);
        const rank = (gapMins > 0 ? 2 : 0) + (isPreferred ? 0 : 1);
        keys[i] = ((rank * (MAX_KEYED_GAP_SECS + 2) + gap) * count) + i;
    }
    keys.sort();

    const order = new Uint32Array(count);
    for (let i = 0; i < count; i++) order[i] = keys[i] % count;
    return order;
}
