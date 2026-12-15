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

export interface FleetQuery {
    regions: string[];
    /** The network read in full; with `bounds`, the others are cut to them. */
    whole: string | null;
    bounds: string | null;
}

/**
 * The `/api/vehicles` query, or the reason it is refused: `regions` known slugs strictly ascending (one URL per set,
 * for the cache), `whole` one of them, `bounds` four numbers.
 */
export function parseFleetQuery(params: URLSearchParams, isKnown: (slug: string) => boolean, isValidBounds: (bounds: string) => boolean): FleetQuery | string {
    const slugs = params.get('regions')?.split(',') ?? [];
    const isCanonical = slugs.length > 0 && slugs.every((slug, i) => isKnown(slug) && (i === 0 || slugs[i - 1] < slug));
    if (!isCanonical) return 'regions must be known city slugs, comma-separated in ascending order';
    const whole = params.get('whole');
    if (whole !== null && !slugs.includes(whole)) return 'whole must be one of regions';
    const bounds = params.get('bounds');
    if (bounds !== null && !isValidBounds(bounds)) return 'bounds must be four comma-separated numbers: south,west,north,east';
    return { regions: slugs, whole, bounds };
}

/**
 * The `/api/{city}/vehicles` path one network is read from: the `whole` network's full fleet, which every client of
 * that city shares, and only the vehicles within `bounds` of each other network, so a fleet barely in view costs little.
 */
export function fleetPath(slug: string, whole: string | null, bounds: string | null): string {
    const path = `/api/${slug}/vehicles`;
    return bounds && slug !== whole ? `${path}?bounds=${bounds}` : path;
}

/** The Cloudflare Access sign-in a preview (`*.pages.dev`) needs on a subrequest; production forwards no cookie. */
export function accessCookie(host: string, cookieHeader: string | null): string | null {
    if (!host.endsWith('.pages.dev') || !cookieHeader) return null;
    return cookieHeader.split(';').map(part => part.trim()).find(part => part.startsWith('CF_Authorization=')) ?? null;
}
