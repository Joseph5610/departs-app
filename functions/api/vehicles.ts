import type { Env } from "../_core/types";
import { CACHE_TTL } from "../_core/config";
import { createErrorResponse, createJsonBodyResponse } from "../_core/apiUtils";
import { getCityConfig, getCityUseCases } from "../_cities/index";
import { accessCookie, fleetPath, networkFleetsBody, parseFleetQuery, type NetworkFleetBody } from "../_core/feed/networkFleets";
import { vehiclesBody, type VehiclesBody } from "../_core/feed/vehiclesBody";
import { isValidBounds } from "../_core/schemas";

/** An answer the city's own route marked uncacheable is its offline one (`/api/{city}/vehicles`). */
const isOfflineAnswer = (res: Response) => /(?:^|[\s,])max-age=0(?:,|$)/.test(res.headers.get('Cache-Control') ?? '');

/**
 * One network's fleet through its own route, a subrequest: it is answered from that URL's edge cache, and
 * a build runs in that request, under its own CPU limit, never summed with the other networks' here.
 */
async function readRoute(url: URL, cookie: string | null): Promise<VehiclesBody | null> {
    try {
        // Spliced as JSON unparsed: only the route's own JSON answer will do, never a login page it redirects to.
        const res = await fetch(url, { redirect: 'manual', headers: cookie ? { Cookie: cookie } : {} });
        if (res.status !== 200 || !res.headers.get('Content-Type')?.startsWith('application/json')) return null;
        return { body: await res.text(), offline: isOfflineAnswer(res) };
    } catch {
        return null;
    }
}

/** A network's whole fleet read here, when its route refused the subrequest (a rate limit): the stored JSON, built only if stale. */
async function readInPlace(url: URL, env: Env, waitUntil: (promise: Promise<unknown>) => void): Promise<VehiclesBody | null> {
    try {
        const slug = url.pathname.split('/')[2];
        const vehicles = getCityUseCases(slug, env).vehicles;
        const ctx = { url, env, waitUntil };
        return (await vehicles.getVehiclesBody?.(ctx)) ?? vehiclesBody(await vehicles.getVehicles(ctx));
    } catch {
        return null;
    }
}

/**
 * `/api/vehicles?regions=brno,idzk&whole=brno&bounds=s,w,n,e`: the map's fleets of several networks in one poll,
 * `whole` in full and the others within `bounds`; every one in full without `bounds`.
 */
export const onRequest: PagesFunction<Env> = async ({ request, env, waitUntil }) => {
    const url = new URL(request.url);
    const query = parseFleetQuery(url.searchParams, slug => getCityConfig(slug) !== null, isValidBounds);
    if (typeof query === 'string') return createErrorResponse(query, 400);

    const cookie = accessCookie(url.hostname, request.headers.get('Cookie'));
    const fleets = await Promise.all(query.regions.map(async (slug): Promise<NetworkFleetBody> => {
        const route = new URL(fleetPath(slug, query.whole, query.bounds), url.origin);
        const body = await readRoute(route, cookie)
            // The selected network must not go missing; another one cut to the view can wait for the next poll.
            ?? (route.search ? null : await readInPlace(route, env, waitUntil));
        return { slug, body };
    }));
    const { body, offline } = networkFleetsBody(fleets);
    return createJsonBodyResponse(body, offline ? 0 : CACHE_TTL.VEHICLES_COMBINED, { revalidate: false });
};
