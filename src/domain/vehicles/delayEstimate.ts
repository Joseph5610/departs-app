import type { StoredEnrichmentPatch, VehicleCollection, VehicleFeature } from '@/types';
import { DELAY_ESTIMATE_CONFIG } from '@/config/transit';
import { ENRICHMENT_CONFIG } from '@/config/data';
import { secondsOfDayIn } from '@/domain/time';
import type { PatchIndex } from '@/domain/realtime';
import { calculateDistance as distance, hasPosition } from '@/lib/geo';
import { tripTimesOf, type StopTimesIndex, type TripTimes } from '@shared/stopTimes';
import { wrapDaySeconds } from '@shared/time';

/** Index of the reported stop on the trip; for a stop served twice, the call nearest in time to `t`. */
function callIndex(trip: TripTimes, stopId: string, t: number): number {
    let best = -1;
    for (let i = 0; i < trip.stopIds.length; i++) {
        if (trip.stopIds[i] !== stopId) continue;
        if (best < 0 || Math.abs(wrapDaySeconds(t - trip.arrivalSecs[i])) < Math.abs(wrapDaySeconds(t - trip.arrivalSecs[best]))) best = i;
    }
    return best;
}

/** Share of the way from `a` to `b` a vehicle at `p` has covered, from its straight-line distances to both. */
function straightLineProgress(a: [number, number], b: [number, number], p: [number, number]): number {
    const fromA = distance(a, p);
    const toB = distance(p, b);
    return fromA + toB > 0 ? fromA / (fromA + toB) : 0.5;
}

/**
 * The call a vehicle at `p` is heading to: the end of the leg it deviates least from (a stop it passes without
 * calling); -1 when it is near none of them, so it is not on this trip.
 */
function legByPosition({ coords }: TripTimes, p: [number, number]): number {
    let best = -1, bestDetour = Infinity;
    for (let i = 1; i < coords.length; i++) {
        const a = coords[i - 1], b = coords[i];
        const leg = distance(a, b);
        const detour = distance(a, p) + distance(p, b) - leg;
        const allowed = Math.max(leg * DELAY_ESTIMATE_CONFIG.LEG_DETOUR_SHARE, DELAY_ESTIMATE_CONFIG.LEG_DETOUR_MIN_M);
        if (detour <= allowed && detour < bestDetour) { bestDetour = detour; best = i; }
    }
    return best;
}

/**
 * A vehicle's delay in seconds from where its trip's timetable puts it at the time of its position: before the
 * trip against its first departure, at a stop against that stop's arrival and departure, between stops against
 * the schedule interpolated by its progress. Null when the trip has finished or the vehicle cannot be placed on it.
 */
export function estimateDelay(vehicle: VehicleFeature, index: StopTimesIndex, timeZone: string): number | null {
    const p = vehicle.properties;
    const isWaiting = p.state_position === 'before_track' || p.state_position === 'before_track_delayed';
    if (!isWaiting && p.state_position !== 'on_track' && p.state_position !== 'at_stop') return null;
    const trip = tripTimesOf(index, p.gtfs_trip_id);
    const atMs = p.origin_timestamp ? Date.parse(p.origin_timestamp) : NaN;
    if (!trip || Number.isNaN(atMs) || !hasPosition(vehicle.geometry.coordinates)) return null;

    const t = secondsOfDayIn(timeZone, atMs);
    if (isWaiting) return finalize(wrapDaySeconds(t - trip.departureSecs[0]));
    let k = p.last_stop_id !== undefined ? callIndex(trip, p.last_stop_id, t) : -1;
    if (k < 0 && p.state_position === 'on_track') k = legByPosition(trip, vehicle.geometry.coordinates);
    if (k < 0) return null;

    const last = trip.coords.length - 1;
    const isAtLastStop = k === last && (p.state_position === 'at_stop'
        || distance(trip.coords[last], vehicle.geometry.coordinates) <= DELAY_ESTIMATE_CONFIG.AT_LAST_STOP_M);
    if (isAtLastStop && wrapDaySeconds(t - trip.arrivalSecs[last]) > DELAY_ESTIMATE_CONFIG.FINISHED_GRACE_S) return null;

    let delay: number;
    if (p.state_position === 'at_stop') {
        const toArrival = wrapDaySeconds(t - trip.arrivalSecs[k]);
        const toDeparture = wrapDaySeconds(t - trip.departureSecs[k]);
        delay = toArrival < 0 ? toArrival : toDeparture > 0 ? toDeparture : 0;
    } else if (k === 0) {
        delay = wrapDaySeconds(t - trip.departureSecs[0]);
    } else {
        const progress = straightLineProgress(trip.coords[k - 1], trip.coords[k], vehicle.geometry.coordinates);
        const scheduled = trip.departureSecs[k - 1] + (trip.arrivalSecs[k] - trip.departureSecs[k - 1]) * progress;
        delay = wrapDaySeconds(t - scheduled);
    }

    return finalize(delay);
}

/** Whole seconds, as other networks report them; null past the plausible maximum. */
function finalize(delay: number): number | null {
    if (!Number.isFinite(delay) || Math.abs(delay) > DELAY_ESTIMATE_CONFIG.MAX_DELAY_S) return null;
    return Math.round(DELAY_ESTIMATE_CONFIG.CLAMP_EARLY ? Math.max(0, delay) : delay);
}

/**
 * The app's own delay estimate for every vehicle of `collection` it can place on its trip, as trip patches.
 * Runs once per fleet poll; `withEstimatedPatches` lays them under the push channel's patches.
 */
export function estimateFleetDelays(
    collection: VehicleCollection | null | undefined,
    index: StopTimesIndex | null,
    timeZone: string,
    receivedAt: number,
): PatchIndex {
    const estimates: PatchIndex = new Map();
    if (!collection?.features.length || !index) return estimates;
    for (const f of collection.features) {
        const { gtfs_trip_id: tripId, vehicle_id: vehicleId, origin_timestamp } = f.properties;
        if (!tripId) continue;
        const delay = estimateDelay(f, index, timeZone);
        if (delay === null) continue;
        estimates.set(tripId, {
            tripId, vehicleId: vehicleId || undefined, delay,
            dataTimestamp: origin_timestamp ? Date.parse(origin_timestamp) : receivedAt, receivedAt, isEstimate: true,
        });
    }
    return estimates;
}

/**
 * The push channel's trip patches with the fleet's `estimates` added, so every consumer of push patches gets
 * them, over the backend's own coarser estimate. The push channel stays the authority: only a vehicle it has
 * sent no fresh delay for (not yet connected, or silent) gets one. Returns `byTripId` itself when nothing is added.
 */
export function withEstimatedPatches(estimates: PatchIndex, byTripId: PatchIndex, byVehicleId: PatchIndex): PatchIndex {
    const freshPush = (patch: StoredEnrichmentPatch | undefined, estimate: StoredEnrichmentPatch) =>
        patch && estimate.receivedAt - patch.receivedAt <= ENRICHMENT_CONFIG.SILENCE_TTL_MS ? patch : undefined;

    let merged: PatchIndex | null = null;
    for (const [tripId, estimate] of estimates) {
        const pushed = freshPush(byTripId.get(tripId), estimate) ?? (estimate.vehicleId ? freshPush(byVehicleId.get(estimate.vehicleId), estimate) : undefined);
        if (pushed?.delay != null) continue;
        merged ??= new Map(byTripId);
        // Carries the push patch's other fields (low floor, run), which this trip patch would otherwise hide.
        merged.set(tripId, { ...pushed, ...estimate });
    }
    return merged ?? byTripId;
}
