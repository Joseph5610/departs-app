import type { Departure, DepartureFeeder, VehicleFeature, FleetLookup, RouteInfo, StoredEnrichmentPatch } from '@/types';
import { DEPARTURES_CONFIG } from '@/config/transit';
import { brandFrom, withLineBranding } from '@/domain/routes/branding';
import { applyEnrichment, freshPatchFor, liveOf, type PatchIndex } from '@/domain/realtime/patches';
import { mapStable } from '@/lib/memoize';
import { transferOutcome } from '@/domain/transfers/outcome';
import type { RouteLookup } from '@/domain/routes/metadata';

/** A departure's route by its id; one the board names otherwise than the timetable goes by its own name first (DÚK's `L2` run as an `L4` train). */
const routeOf = (dep: Departure, byShortName: RouteLookup, byId: Map<string, RouteInfo>): { route?: RouteInfo; timetableLine?: string } => {
    const timetabled = dep.route_id ? byId.get(dep.route_id) : undefined;
    if (!timetabled || timetabled.name === String(dep.line)) return { route: timetabled ?? brandFrom(dep.line, dep.type, byShortName) };
    return { route: brandFrom(dep.line, dep.type, byShortName) ?? timetabled, timetableLine: timetabled.name };
};

/** Overwrites `route_color` on a departure and its feeders/continuation from the routes join. */
function withRouteMetadata(departures: Departure[], byShortName: RouteLookup, byId: Map<string, RouteInfo>): Departure[] {
    if (!departures.length || (byShortName.size === 0 && byId.size === 0)) return departures;

    return mapStable(departures, (dep) => {
        const { route, timetableLine } = routeOf(dep, byShortName, byId);
        const connections = dep.connections && mapStable(dep.connections, (c) => {
            const r = brandFrom(c.line, c.type, byShortName, c.route_id, byId);
            return r ? { ...c, route_color: r.route_color } : c;
        });
        const continues_as = dep.continues_as && withLineBranding(dep.continues_as, byId, byShortName);

        if (!route && connections === dep.connections && continues_as === dep.continues_as) return dep;
        return { ...dep, ...(route ? { route_color: route.route_color } : {}), ...(timetableLine ? { timetableLine } : {}), connections, continues_as };
    });
}

/** AC and low-floor of each departure's live vehicle from the fleet register; the live stream may still override them. */
function withFleetMetadata(departures: Departure[], fleet: FleetLookup | undefined): Departure[] {
    if (!fleet) return departures;
    return mapStable(departures, (dep) => {
        const metadata = dep.vehicleId ? fleet(dep.vehicleId) : undefined;
        if (metadata?.is_air_conditioned === undefined && metadata?.is_wheelchair_accessible === undefined) return dep;
        return {
            ...dep,
            is_air_conditioned: metadata.is_air_conditioned ?? dep.is_air_conditioned,
            is_wheelchair_accessible: metadata.is_wheelchair_accessible ?? dep.is_wheelchair_accessible,
        };
    });
}

/**
 * A push patch's delay change on the departure, when newer than the one its fetches found; one older than
 * the board's data by more than its visible time stays off, so opening a board does not replay it.
 */
function withPushedDelayChange(dep: Departure, patch: StoredEnrichmentPatch | undefined, baseTimestamp: number): Departure {
    const changedAt = patch?.delayChangedAt;
    if (changedAt === undefined || changedAt <= (dep.lastDelayUpdate ?? 0) || changedAt < baseTimestamp - DEPARTURES_CONFIG.DELAY_DELTA_VISIBLE_MS) return dep;
    return { ...dep, delayDelta: patch?.delayDelta, lastDelayUpdate: changedAt };
}

/**
 * Applies push patches to departures and drops those whose expected time is past the grace period.
 * `tripIndex` supplies the vehicle ID from the live stream when the departures response lacks it.
 */
function withLivePatches(
    departures: Departure[],
    tripIndex: Map<string, VehicleFeature>,
    byTripId: PatchIndex,
    byVehicleId: PatchIndex,
    baseTimestamp: number,
): Departure[] {
    const cutoff = baseTimestamp - DEPARTURES_CONFIG.PAST_GRACE_MS;
    return departures
        .map((dep) => {
            const vehicleId = dep.vehicleId || (dep.tripId ? liveOf(dep.tripId, tripIndex)?.vehicle_id : undefined) || undefined;
            const patched = applyEnrichment(dep, dep.tripId, vehicleId, byTripId, byVehicleId, baseTimestamp);
            const enriched = withPushedDelayChange(patched, freshPatchFor(dep.tripId, vehicleId, byTripId, byVehicleId, baseTimestamp), baseTimestamp);
            return vehicleId && !enriched.vehicleId ? { ...enriched, vehicleId } : enriched;
        })
        .filter((dep) => Date.parse(dep.timestamp) >= cutoff);
}

/**
 * Each feeder's live `hold_s`/`will_miss` from its own current delay; the backend only sends
 * `base_hold_s`, the hold for an on-time feeder.
 */
function withFeederHold(departures: Departure[], tripIndex: Map<string, VehicleFeature>): Departure[] {
    return mapStable(departures, (dep): Departure => {
        if (!dep.connections?.length) return dep;
        const connections = dep.connections.map((f): DepartureFeeder => {
            const delay = liveOf(f.trip_id, tripIndex)?.delay;
            if (typeof delay !== 'number') return { ...f, hold_s: null, will_miss: false };
            const neededHoldS = f.base_hold_s + delay;
            return { ...f, hold_s: Math.max(0, neededHoldS), will_miss: transferOutcome(neededHoldS, 0, f.max_wait_s).kind === 'missed' };
        });
        return { ...dep, connections };
    });
}

/** The full live pipeline for fetched departures: static branding, fleet register, push patches and past-drop, then feeder holds. */
export function enrichLiveDepartures(
    departures: Departure[],
    tripIndex: Map<string, VehicleFeature>,
    byTripId: PatchIndex,
    byVehicleId: PatchIndex,
    byShortName: RouteLookup,
    byId: Map<string, RouteInfo>,
    baseTimestamp: number,
    fleet?: FleetLookup,
): Departure[] {
    const branded = withFleetMetadata(withRouteMetadata(departures, byShortName, byId), fleet);
    const patched = withLivePatches(branded, tripIndex, byTripId, byVehicleId, baseTimestamp);
    return withFeederHold(patched, tripIndex);
}
