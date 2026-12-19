import type { Env } from './_core/types';
import { isUnder, matchRoute, type RoutePattern } from './_core/routeMatch';
import { onRequest as apiMiddleware } from './api/_middleware';
import { onRequest as alerts } from './api/[city]/alerts';
import { onRequest as departures } from './api/[city]/departures';
import { onRequestPost as disruptions } from './api/[city]/disruptions';
import { onRequest as infotexts } from './api/[city]/infotexts';
import { onRequestPost as ride } from './api/[city]/ride';
import { onRequest as vehicleDetail } from './api/[city]/vehicle-detail';
import { onRequest as vehicles } from './api/[city]/vehicles';
import { onRequest as debugFeed } from './api/admin/[city]/debug-feed';
import { onRequestGet as adminFeedback } from './api/admin/feedback';
import { onRequest as cities } from './api/cities';
import { onRequestPost as feedback } from './api/feedback';
import { onRequest as mcp } from './mcp';
import { onRequest as sitemap } from './sitemap.xml';

type Handler = PagesFunction<Env>;
type AssetsEnv = Env & { ASSETS: Fetcher };

/** Every file route under `functions/`, literal paths before parameterised ones as Pages orders them. */
export const ROUTES: RoutePattern<Handler>[] = [
    { path: '/sitemap.xml', handler: sitemap },
    { path: '/mcp', handler: mcp },
    { path: '/api/cities', handler: cities },
    { path: '/api/feedback', method: 'POST', handler: feedback },
    { path: '/api/admin/feedback', method: 'GET', handler: adminFeedback },
    { path: '/api/admin/:city/debug-feed', handler: debugFeed },
    { path: '/api/:city/alerts', handler: alerts },
    { path: '/api/:city/departures', handler: departures },
    { path: '/api/:city/disruptions', method: 'POST', handler: disruptions },
    { path: '/api/:city/infotexts', handler: infotexts },
    { path: '/api/:city/ride', method: 'POST', handler: ride },
    { path: '/api/:city/vehicle-detail', handler: vehicleDetail },
    { path: '/api/:city/vehicles', handler: vehicles },
];

/**
 * The Pages `_worker.js` entry: routes `functions/` by a plain segment match instead of the generated
 * template, which compiles a path-to-regexp matcher per route on every request. `_routes.json` and
 * this table must name the same paths.
 */
export default {
    async fetch(request: Request<unknown, IncomingRequestCfProperties>, env: AssetsEnv, ctx: ExecutionContext): Promise<Response> {
        const { pathname } = new URL(request.url);
        const route = matchRoute(ROUTES, request.method, pathname);
        const assets = () => env.ASSETS.fetch(request);

        const context = async (handler: Handler, params: Record<string, string>, next: () => Promise<Response>) => handler({
            request,
            env,
            params,
            data: {},
            functionPath: pathname,
            waitUntil: (promise) => ctx.waitUntil(promise),
            passThroughOnException: () => ctx.passThroughOnException(),
            next,
        });
        const answer = () => (route ? context(route.handler, route.params, assets) : assets());

        return isUnder('/api', pathname) ? context(apiMiddleware as Handler, {}, answer) : answer();
    },
};
