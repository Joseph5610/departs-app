import * as z from 'zod/mini';
import { API_LIMITS, ERROR_MESSAGES } from './config';
import { ApiError } from './errors';

/**
 * Zod schemas for validating incoming URL query parameters.
 */

// Strips everything but id characters; never allow `.`, so no id can hold `..` (IDZK trip ids contain `/`).
const sanitizeId = (id: string) => id.replace(/[^a-zA-Z0-9_,:/-]/g, '');

/** A query param given once or repeated, always as an array. */
const arrayParam = () => z._default(
    z.pipe(
        z.pipe(z.union([z.string(), z.array(z.string())]), z.transform((val) => (Array.isArray(val) ? val : [val]))),
        z.transform(arr => arr.map(sanitizeId).filter(id => id.length > 0)),
    ),
    [],
);

export const vehicleDetailQuerySchema = z.lazy(() => z.object({
    vehicleId: z.pipe(z.nullable(z.optional(z.string())), z.transform(val => val ? sanitizeId(val) : null)),
    tripId: z.pipe(z.string(), z.transform(sanitizeId)).check(z.refine(val => val.length > 0, "Valid tripId is required")),
}));

export const departuresQuerySchema = z.lazy(() => z.object({
    stopId: arrayParam().check(z.refine(
        ids => ids.length <= API_LIMITS.DEPARTURE_STOP_IDS,
        `A departures request may name at most ${API_LIMITS.DEPARTURE_STOP_IDS} stops.`
    )),
    perLine: z.optional(z.pipe(z.string(), z.transform(Number)).check(z.refine(
        n => Number.isInteger(n) && n >= 1 && n <= API_LIMITS.DEPARTURE_PER_LINE_MAX,
        `perLine must be an integer from 1 to ${API_LIMITS.DEPARTURE_PER_LINE_MAX}.`
    ))),
}));

/**
 * Safely converts URLSearchParams to a plain object handling duplicate keys
 * as arrays, and parses it with the provided Zod schema.
 */
export function parseSearchParams<T extends z.ZodMiniType>(
    searchParams: URLSearchParams,
    schema: T
): z.output<T> {
    const obj: Record<string, string | string[]> = {};
    for (const key of searchParams.keys()) {
        const values = searchParams.getAll(key);
        obj[key] = values.length === 1 ? values[0] : values;
    }
    const parsed = schema.safeParse(obj);
    if (!parsed.success) throw new ApiError(ERROR_MESSAGES.INVALID_REQUEST_PARAMETERS, 400);
    return parsed.data;
}
