import type { TripTwin, VehicleCollection, VehicleFeature, VehicleProperties } from '@/types';
import { calculateDistance, hasPosition } from '@/lib/geo';
import { SHARED_GROUND } from '@/config/map';

/** What makes a neighbouring network's vehicle the same as one of the selected network's. */
export interface VehicleTwinRule {
    /** Within this, a vehicle of the same line heading the same way is the same one, whatever the two networks say of its delay. */
    nearM: number;
    /** Within this, it is the same one if both delays are known and agree, and it heads the same way where both say (as within `nearM`). */
    radiusM: number;
    maxDelayGapS: number;
    maxBearingGapDeg: number;
}

type TwinFields = Pick<VehicleProperties, 'route_type' | 'route_short_name' | 'delay' | 'bearing'>;

const lineKey = (v: TwinFields) => `${v.route_type}|${String(v.route_short_name ?? '').toUpperCase()}`;

const bearingGap = (x: number, y: number) => {
    const gap = Math.abs(x - y) % 360;
    return Math.min(gap, 360 - gap);
};

/**
 * Whether `b`, of the same line and mode as `a`, is the same vehicle. The networks' positions of one
 * vehicle can lag each other by a kilometre or more, and their delays can differ by half an hour.
 */
const isSameVehicle = (a: TwinFields, aPos: [number, number], b: VehicleFeature, rule: VehicleTwinRule): boolean => {
    const at = b.geometry?.coordinates;
    if (!hasPosition(at)) return false;
    const distance = calculateDistance(aPos, at);
    if (distance > rule.radiusM) return false;
    const p = a.bearing, q = b.properties.bearing;
    if (p != null && q != null && bearingGap(p, q) > rule.maxBearingGapDeg) return false;
    if (distance <= rule.nearM) return true;
    const x = a.delay, y = b.properties.delay;
    return x != null && y != null && Math.abs(x - y) <= rule.maxDelayGapS;
};

const byLine = (collection: VehicleCollection): Map<string, VehicleFeature[]> => {
    const index = new Map<string, VehicleFeature[]>();
    for (const f of collection.features) {
        const list = index.get(lineKey(f.properties));
        if (list) list.push(f);
        else index.set(lineKey(f.properties), [f]);
    }
    return index;
};

/**
 * `other` without the vehicles the selected network already shows, by `isSameVehicle` (PID and DÚK both
 * list the regional lines between them).
 * Returns `other` itself when none is left out.
 */
export function withoutTwinVehicles(other: VehicleCollection | null, own: VehicleCollection | null | undefined, rule: VehicleTwinRule): VehicleCollection | null {
    if (!other?.features.length || !own?.features.length) return other;
    const ownByLine = byLine(own);
    const isTwin = (f: VehicleFeature) => {
        const pos = f.geometry?.coordinates;
        return hasPosition(pos) && (ownByLine.get(lineKey(f.properties)) ?? []).some(o => isSameVehicle(f.properties, pos, o, rule));
    };
    const kept = other.features.filter(f => !isTwin(f));
    return kept.length === other.features.length ? other : { ...other, features: kept };
}

/** The selected network's vehicles with the neighbours' (`overlay`) appended, less those it shows already; `own` itself when there are none. */
export function withNeighbourVehicles(own: VehicleCollection | null | undefined, overlay: VehicleCollection | null): VehicleCollection | null {
    const others = withoutTwinVehicles(overlay, own, SHARED_GROUND.TWIN_VEHICLE);
    if (!others?.features.length) return own ?? null;
    return own ? { ...own, features: [...own.features, ...others.features] } : others;
}

/** The neighbouring network's report of `vehicle` at `pos`, if `others` holds one (the vehicle panel's link to it). */
export function twinVehicleOf(vehicle: TwinFields, pos: readonly number[] | null | undefined, others: VehicleCollection | null | undefined, rule: VehicleTwinRule): VehicleFeature | undefined {
    if (!hasPosition(pos) || !others?.features.length) return undefined;
    const key = lineKey(vehicle);
    return others.features.find(f => lineKey(f.properties) === key && isSameVehicle(vehicle, pos, f, rule));
}

/** The twin trip whose vehicle the map leaves out, as the open one stands for both; none while the open one has no position to draw. */
export const replacedTwinTripId = (open: { geometry?: { coordinates: number[] } | null } | null, twin: TripTwin | null): string | undefined =>
    hasPosition(open?.geometry?.coordinates) ? twin?.tripId : undefined;
