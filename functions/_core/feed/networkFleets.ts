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

/**
 * The `/api/vehicles` networks, or the reason they are refused: known slugs strictly ascending, so each set has one
 * URL, which every client polling it shares through the edge cache.
 */
export function parseRegions(params: URLSearchParams, isKnown: (slug: string) => boolean): string[] | string {
    const slugs = params.get('regions')?.split(',') ?? [];
    const isCanonical = slugs.length > 0 && slugs.every((slug, i) => isKnown(slug) && (i === 0 || slugs[i - 1] < slug));
    return isCanonical ? slugs : 'regions must be known city slugs, comma-separated in ascending order';
}

/** The Cloudflare Access sign-in a preview (`*.pages.dev`) needs on a subrequest; production forwards no cookie. */
export function accessCookie(host: string, cookieHeader: string | null): string | null {
    if (!host.endsWith('.pages.dev') || !cookieHeader) return null;
    return cookieHeader.split(';').map(part => part.trim()).find(part => part.startsWith('CF_Authorization=')) ?? null;
}
