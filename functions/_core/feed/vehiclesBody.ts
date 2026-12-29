import type { AppVehicleCollection } from '../types';
import { feedStatusAt } from './freshness';
import type { CachedFleet } from './vehicleCache';

/** The unfiltered vehicles answer as JSON, and whether it is the offline one (which the edge must not hold). */
export interface VehiclesBody {
    body: string | Uint8Array;
    offline: boolean;
}

/** The map's vehicles answer for a stored fleet, with the status its age earns, from its UTF-8 bytes: no parse, re-serialize or re-encode. */
export function fleetBody(fleet: CachedFleet): VehiclesBody {
    const status = feedStatusAt(fleet.lastUpdated ? Date.parse(fleet.lastUpdated) : NaN);
    if (status === 'upstream_offline') return offlineBody(fleet.lastUpdated);
    return { body: fleet.answerBytes(status), offline: false };
}

export function offlineBody(lastUpdated?: string): VehiclesBody {
    const offline: AppVehicleCollection = { type: 'FeatureCollection', features: [], status: 'upstream_offline', last_updated: lastUpdated };
    return { body: JSON.stringify(offline), offline: true };
}
