import * as z from 'zod/mini';

/** Turnstile's siteverify answer. */
export const turnstileOutcomeSchema = z.object({ success: z.boolean(), 'error-codes': z.optional(z.array(z.string())) });
