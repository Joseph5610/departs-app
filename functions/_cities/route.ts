import type { EventContext } from "@cloudflare/workers-types";
import type { CityRequestContext, Env } from "../_core/types";
import { createErrorResponse, createRevalidatedResponse, createSuccessResponse, handleError, toCityRequestContext } from "../_core/apiUtils";
import type { CityUseCases } from "../_domain/useCases";
import type { City } from "./types";
import { getCity, useCasesOf } from "./index";

/**
 * Wraps an API route: resolves the city from the path, hands its use-cases to `handler`, and turns
 * the result or a thrown error into a standardized response. `cacheTtl` may depend on the result; `isRevalidated`
 * spares a client the download of an answer it already holds.
 */
export function withCityRoute<T>(
    handler: (city: CityUseCases, context: CityRequestContext) => Promise<T>,
    cacheTtl: number | ((result: T) => number),
    { isRevalidated = false }: { isRevalidated?: boolean } = {}
): (context: EventContext<Env, string, unknown>) => Promise<Response> {
    return withCity(async (city, context) => {
        const result = await handler(await useCasesOf(city, context.env), toCityRequestContext(context));
        const maxAge = typeof cacheTtl === 'function' ? cacheTtl(result) : cacheTtl;
        return isRevalidated
            ? createRevalidatedResponse(result, maxAge, context.request.headers.get('If-None-Match'))
            : createSuccessResponse(result, maxAge);
    });
}

/**
 * `withCityRoute` for a handler that builds its own `Response`.
 */
export function withCityResponseRoute(
    handler: (city: CityUseCases, context: CityRequestContext) => Promise<Response>
): (context: EventContext<Env, string, unknown>) => Promise<Response> {
    return withCity(async (city, context) => handler(await useCasesOf(city, context.env), toCityRequestContext(context)));
}

function withCity(
    respond: (city: City, context: EventContext<Env, string, unknown>) => Promise<Response>
): (context: EventContext<Env, string, unknown>) => Promise<Response> {
    return async (context) => {
        const param = context.params.city;
        const slug = typeof param === 'string' ? param : '';

        if (!slug || !/^[a-z0-9-]+$/.test(slug)) {
            return createErrorResponse('Invalid city format', 400);
        }

        const city = getCity(slug);

        if (!city) {
            return createErrorResponse('City not found', 404);
        }

        try {
            return await respond(city, context);
        } catch (error) {
            return handleError(error);
        }
    };
}
