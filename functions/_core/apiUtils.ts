import { ApiError } from "./errors";
import { CACHE_TTL, ERROR_MESSAGES } from "./config";
import type { EventContext } from "@cloudflare/workers-types";
import type { CityRequestContext, Env } from "./types";

/** The city use-case's actual inputs, read off the real Cloudflare request context. */
export function toCityRequestContext(context: EventContext<Env, string, unknown>): CityRequestContext {
    return {
        url: new URL(context.request.url),
        env: context.env,
        waitUntil: (promise) => context.waitUntil(promise),
    };
}

/**
 * Creates a standardized JSON error response.
 *
 * @param message Error message to display
 * @param status HTTP status code (default: 500)
 * @returns Response object
 */
export function createErrorResponse(message: string, status: number = 500): Response {
    return new Response(JSON.stringify({
        error: true,
        message,
        status
    }), {
        status,
        headers: {
            "Content-Type": "application/json",
            "Cache-Control": "no-store",
        }
    });
}

/**
 * Converts thrown errors (like ApiError) into standardized JSON Responses.
 */
export function handleError(error: unknown): Response {
    if (error instanceof ApiError) {
        return createErrorResponse(error.message, error.status);
    }
    console.error("Unhandled API Error:", error);
    return createErrorResponse(ERROR_MESSAGES.GENERIC_INTERNAL, 500);
}

/**
 * Reads the request body, aborting once it exceeds `maxBytes`. Returns null if it does.
 *
 * Checking the length after `request.text()` would be too late — the buffering has already happened —
 * so the stream is consumed in chunks and cancelled as soon as the budget is blown.
 */
export async function readBoundedText(request: Request, maxBytes: number): Promise<string | null> {
    const declared = Number(request.headers.get("content-length"));
    if (Number.isFinite(declared) && declared > maxBytes) return null;

    const reader = request.body?.getReader();
    if (!reader) return "";

    const chunks: Uint8Array[] = [];
    let total = 0;
    for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        total += value.byteLength;
        if (total > maxBytes) {
            await reader.cancel();
            return null;
        }
        chunks.push(value);
    }

    const body = new Uint8Array(total);
    let offset = 0;
    for (const chunk of chunks) {
        body.set(chunk, offset);
        offset += chunk.byteLength;
    }
    return new TextDecoder().decode(body);
}

/** A request's JSON body (null when it isn't JSON), or a 413 response when it is larger than `maxBytes`. */
export async function readJsonBody(request: Request, maxBytes: number): Promise<unknown> {
    const text = await readBoundedText(request, maxBytes);
    if (text === null) return createErrorResponse('Payload too large.', 413);
    try {
        return JSON.parse(text);
    } catch {
        return null;
    }
}

/**
 * Creates a standardized JSON success response with appropriate Cache-Control headers.
 *
 * @param data Data to return in the response body
 * @param maxAge Cache max-age in seconds (default: 10)
 * @returns Response object
 */
export function createSuccessResponse(data: unknown, maxAge: number = 10): Response {
    return createJsonBodyResponse(JSON.stringify(data), maxAge);
}

/**
 * `createSuccessResponse` for a body that is already serialized JSON, such as a cached vehicle snapshot.
 *
 * @param body Serialized JSON body
 * @param maxAge Cache max-age in seconds (default: 10)
 * @returns Response object
 */
export function createJsonBodyResponse(body: BodyInit | null, maxAge: number = 10, status: number = 200): Response {
    // Without `stale-while-revalidate` (capped at 60s), a TTL equal to the poll interval expires as each poll arrives.
    const staleWhileRevalidate = Math.min(maxAge, 60);
    // An uncacheable answer (max-age 0, e.g. an offline feed) must not be revived on error either.
    const staleIfError = maxAge > 0 ? `, stale-if-error=${CACHE_TTL.STALE_IF_ERROR}` : '';
    const cacheControl = `public, max-age=${maxAge}, s-maxage=${maxAge}, stale-while-revalidate=${staleWhileRevalidate}${staleIfError}`;

    return new Response(body, {
        status,
        headers: {
            "Content-Type": "application/json",
            "Cache-Control": cacheControl,
        }
    });
}

/**
 * `createSuccessResponse` for data that mostly stays the same between two reads: it carries an `ETag` of its
 * content, and a client that already holds that content (`ifNoneMatch`, its `If-None-Match`) gets an empty 304.
 */
export async function createRevalidatedResponse(data: unknown, maxAge: number, ifNoneMatch: string | null): Promise<Response> {
    const body = JSON.stringify(data);
    const digest = new Uint8Array(await crypto.subtle.digest('SHA-1', new TextEncoder().encode(body)));
    const tag = `"${Array.from(digest, byte => byte.toString(16).padStart(2, '0')).join('')}"`;
    const isHeld = ifNoneMatch?.split(',').some(held => held.trim().replace(/^W\//, '') === tag) ?? false;

    const response = createJsonBodyResponse(isHeld ? null : body, maxAge, isHeld ? 304 : 200);
    // Weak: Cloudflare compresses the answer on the way, which drops or weakens a strong one.
    response.headers.set('ETag', `W/${tag}`);
    return response;
}

const LOCAL_ORIGIN_PATTERNS = [
    /^http:\/\/localhost:\d+$/,
    /^http:\/\/127\.0\.0\.1:\d+$/
];

/** The app's own host (whatever domain serves this deployment) or a local dev server. */
export const isAllowedOrigin = (origin: string | null, requestUrl: string): boolean => {
    if (!origin) return false;
    return origin === new URL(requestUrl).origin || LOCAL_ORIGIN_PATTERNS.some(pattern => pattern.test(origin));
};
