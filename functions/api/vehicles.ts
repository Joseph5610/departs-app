import type { Env } from "../_core/types";
import { CACHE_TTL } from "../_core/config";
import { createErrorResponse, createJsonBodyResponse } from "../_core/apiUtils";
import { getCityConfig } from "../_cities/index";
import { networkFleetsBody, parseRegions, type NetworkFleetBody } from "../_core/feed/networkFleets";

/** An answer the city's own route marked uncacheable is its offline one (`/api/{city}/vehicles`). */
const isOfflineAnswer = (res: Response) => /(?:^|[\s,])max-age=0(?:,|$)/.test(res.headers.get('Cache-Control') ?? '');

/**
 * One network's fleet through its own route, a subrequest: it is answered from that URL's edge cache, and
 * a build runs in that request, under its own CPU limit, never summed with the other networks' here.
 */
async function readFleet(origin: string, slug: string, cookie: string | null): Promise<NetworkFleetBody> {
    try {
        // Spliced as JSON unparsed: only the route's own JSON answer will do, never a login page it redirects to.
        // A preview behind Cloudflare Access admits the subrequest only with the caller's sign-in cookie.
        const res = await fetch(`${origin}/api/${slug}/vehicles`, { redirect: 'manual', headers: cookie ? { Cookie: cookie } : {} });
        if (res.status !== 200 || !res.headers.get('Content-Type')?.startsWith('application/json')) return { slug, body: null };
        return { slug, body: { body: await res.text(), offline: isOfflineAnswer(res) } };
    } catch {
        return { slug, body: null };
    }
}

/** `/api/vehicles?regions=brno,idzk`: the map's fleets of several networks in one poll. */
export const onRequest: PagesFunction<Env> = async ({ request }) => {
    const url = new URL(request.url);
    const regions = parseRegions(url.searchParams.get('regions'), slug => getCityConfig(slug) !== null);
    if (!regions) return createErrorResponse('regions must be known city slugs, comma-separated in ascending order', 400);

    const fleets = await Promise.all(regions.map(slug => readFleet(url.origin, slug, request.headers.get('Cookie'))));
    const { body, offline } = networkFleetsBody(fleets);
    return createJsonBodyResponse(body, offline ? 0 : CACHE_TTL.VEHICLES);
};
