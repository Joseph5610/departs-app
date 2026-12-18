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

/** One fleet poll's `/api/vehicles` request: every network in view, whole. */
export const fleetPollPath = (regions: string): string => `/vehicles?regions=${regions}`;
