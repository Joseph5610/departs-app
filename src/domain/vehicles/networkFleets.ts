import type { AppNetworkFleets } from '@shared/api';
import type { VehicleCollection } from '@/types';
import { withPositions } from './viewFilter';

/** The fleets of the selected network and the others in view, by network slug, as one poll read them. */
export type NetworkFleets = Readonly<Record<string, VehicleCollection>>;

export interface ReadFleets {
    fleets: NetworkFleets;
    /** Networks down this poll whose last positions, still recent, are kept instead. */
    held: string[];
}

const isRecent = (fleet: VehicleCollection | undefined, nowMs: number, maxKeptAgeMs: number): fleet is VehicleCollection => {
    const updatedMs = fleet?.last_updated ? Date.parse(fleet.last_updated) : NaN;
    return !!fleet?.features.length && nowMs - updatedMs < maxKeptAgeMs;
};

/**
 * Each network of an `/api/vehicles` answer on its own: one that is offline or could not be read keeps its
 * `previous` positions while they are recent, so one network's outage neither blanks it nor holds the others.
 */
export function readNetworkFleets(answer: AppNetworkFleets, previous: NetworkFleets | undefined, nowMs: number, maxKeptAgeMs: number): ReadFleets {
    const fleets: Record<string, VehicleCollection> = {};
    const held: string[] = [];
    for (const slug of [...Object.keys(answer.networks), ...(answer.failed ?? [])]) {
        const collection = answer.networks[slug];
        if (collection && collection.status !== 'upstream_offline') {
            fleets[slug] = withPositions(collection);
            continue;
        }
        const kept = previous?.[slug];
        if (isRecent(kept, nowMs, maxKeptAgeMs)) {
            fleets[slug] = kept;
            held.push(slug);
        } else if (collection) {
            fleets[slug] = withPositions(collection);
        }
    }
    return { fleets, held };
}

/** One network's fleet out of the polled networks'. */
export const fleetOf = (fleets: NetworkFleets | undefined, city: string): VehicleCollection | null => fleets?.[city] ?? null;

/** Whether the selected network has no fresh fleet in a poll: held back from an outage, or not read at all. */
export const isFleetDown = ({ fleets, held }: ReadFleets, city: string): boolean => held.includes(city) || !fleets[city];

const fleetsQuery = (regions: readonly string[]) => `/vehicles?regions=${regions.join(',')}`;

/**
 * One fleet poll's `/api/vehicles` request: the selected network whole, and with others, those cut to `bounds`,
 * so a network barely in view costs little. Without bounds every fleet is read whole.
 */
export function fleetPollPath(regions: readonly string[], selected: string, bounds: string | null): string {
    return regions.length > 1 && bounds ? `${fleetsQuery(regions)}&whole=${selected}&bounds=${bounds}` : fleetsQuery(regions);
}

/** The request that cuts only the other networks to a new view after a pan; null with no others or no view. */
export function recutPath(regions: readonly string[], selected: string, bounds: string | null): string | null {
    const others = regions.filter(city => city !== selected);
    return others.length && bounds ? `${fleetsQuery(others)}&bounds=${bounds}` : null;
}

/**
 * The polled fleets with the other networks replaced by a recut's (those now in view, cut to it); the selected
 * network's fleet is kept as it is, and a network the recut no longer names is dropped.
 */
export function withRecutFleets(current: NetworkFleets, recut: NetworkFleets, selected: string): NetworkFleets {
    const next: Record<string, VehicleCollection> = {};
    if (current[selected]) next[selected] = current[selected];
    for (const [city, fleet] of Object.entries(recut)) if (city !== selected) next[city] = fleet;
    return next;
}
