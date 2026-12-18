import type { AppVehicleCollection } from '@shared/api';
import type { VehicleCollection } from '@/types';
import { withPositions } from './viewFilter';

/** The fleets of the selected network and the others in view, by network slug, as one poll read them. */
export type NetworkFleets = Readonly<Record<string, VehicleCollection>>;

/** One poll's answers, by network: those read, and the networks whose request failed. */
export interface FleetAnswers {
    networks: Readonly<Record<string, AppVehicleCollection>>;
    failed?: readonly string[];
}

/** The answers of a poll's parallel `/api/{city}/vehicles` requests, in `slugs` order. */
export function collectFleetAnswers(slugs: readonly string[], settled: ReadonlyArray<PromiseSettledResult<AppVehicleCollection>>): FleetAnswers {
    const networks: Record<string, AppVehicleCollection> = {};
    const failed: string[] = [];
    slugs.forEach((slug, i) => {
        const result = settled[i];
        if (result?.status === 'fulfilled') networks[slug] = result.value;
        else failed.push(slug);
    });
    return { networks, failed };
}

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
 * Each network of a poll on its own: one that is offline or could not be read keeps its
 * `previous` positions while they are recent, so one network's outage neither blanks it nor holds the others.
 */
export function readNetworkFleets(answer: FleetAnswers, previous: NetworkFleets | undefined, nowMs: number, maxKeptAgeMs: number): ReadFleets {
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
