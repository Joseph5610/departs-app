import type { VehiclesBody } from './vehiclesBody';

/** One network's `/api/{city}/vehicles` answer as read, or null when it could not be read. */
export interface NetworkFleetBody {
    slug: string;
    body: VehiclesBody | null;
}

/**
 * The `AppNetworkFleets` answer, spliced from the networks' own serialized answers without parsing them:
 * the combined request must stay as cheap as the string work, each fleet's build having its own request.
 * Offline when any network is, so the edge does not hold an outage.
 */
export function networkFleetsBody(fleets: readonly NetworkFleetBody[]): VehiclesBody {
    const read = fleets.filter((f): f is { slug: string; body: VehiclesBody } => f.body !== null);
    const failed = fleets.filter(f => f.body === null).map(f => f.slug);
    const networks = read.map(f => `${JSON.stringify(f.slug)}:${f.body.body}`).join(',');
    const failedPart = failed.length ? `,"failed":${JSON.stringify(failed)}` : '';
    return {
        body: `{"networks":{${networks}}${failedPart}}`,
        offline: failed.length > 0 || read.some(f => f.body.offline),
    };
}

/** The asked networks from a `regions` parameter: known slugs, strictly ascending, so each set has one URL to cache. */
export function parseRegions(param: string | null, isKnown: (slug: string) => boolean): string[] | null {
    if (!param) return null;
    const slugs = param.split(',');
    const isCanonical = slugs.every((slug, i) => isKnown(slug) && (i === 0 || slugs[i - 1] < slug));
    return isCanonical ? slugs : null;
}

/**
 * The `/api/{city}/vehicles` path one network is read from: the `whole` network's full fleet, which every client of
 * that city shares, and only the vehicles within `bounds` of each other network, so a fleet barely in view costs little.
 */
export function fleetPath(slug: string, whole: string | null, bounds: string | null): string {
    const path = `/api/${slug}/vehicles`;
    return bounds && slug !== whole ? `${path}?bounds=${bounds}` : path;
}
