import type { ZodMiniType } from 'zod/mini';
import { createErrorResponse, createSuccessResponse, readJsonBody } from '../_core/apiUtils';
import { PUSH } from '../_core/config';
import { isDeviceKey, type PushTarget } from '../_core/push/webPush';
import type { Env } from '../_core/types';

/** What every push request names: a subscription to register with the app page its pushes open, or an endpoint to drop. */
type PushRequest = { action: 'add'; subscription: PushTarget; path: string } | { action: 'remove'; endpoint: string };

interface PushRoute<Body extends PushRequest> {
    /** The Durable Objects taking the registrations; undefined where the ride-push Worker isn't deployed. */
    watches: (env: Env) => DurableObjectNamespace | undefined;
    isOffered: (city: string) => boolean;
    schema: () => Promise<ZodMiniType<Body>>;
    /** The watch a request goes to and what it is told, or the response refusing the request. `navigate` is the page to open, `ip` the caller's address. */
    toWatch: (body: Body, context: { city: string; ip: string | null; navigate: (path: string) => string }) => { name: string; command: unknown } | Response;
}

/** A `POST /api/[city]/…` that registers a device for pushes or withdraws it: validates the request and hands it to its watch. */
export const pushRoute = <Body extends PushRequest>({ watches, isOffered, schema, toWatch }: PushRoute<Body>): PagesFunction<Env> => async ({ request, env, params }) => {
    const city = String(params.city);
    if (!isOffered(city)) return createErrorResponse('City not found', 404);
    const namespace = watches(env);
    if (!namespace) return createErrorResponse('Push is not available.', 503);

    const json = await readJsonBody(request, PUSH.MAX_BODY_BYTES);
    if (json instanceof Response) return json;
    const parsed = (await schema()).safeParse(json);
    if (!parsed.success) return createErrorResponse('Invalid payload.', 400);
    const body = parsed.data;
    if (body.action === 'add' && !(await isDeviceKey(body.subscription.keys.p256dh))) return createErrorResponse('Invalid payload.', 400);

    const target = toWatch(body, { city, ip: request.headers.get('CF-Connecting-IP'), navigate: path => new URL(path, request.url).href });
    if (target instanceof Response) return target;
    const response = await namespace.get(namespace.idFromName(target.name)).fetch('https://watch.internal/', { method: 'POST', body: JSON.stringify(target.command) });
    if (response.status === 429) return createErrorResponse('Too many registrations.', 429);
    if (response.status === 409) return createErrorResponse('Too many riders on this trip.', 409);
    return response.ok ? createSuccessResponse({ ok: true }, 0) : createErrorResponse('Push failed.', 502);
};
