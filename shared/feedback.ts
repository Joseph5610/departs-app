/**
 * The feedback form's body, as the app sends it and the endpoint validates and stores it in KV.
 * Unknown keys are stripped, so a diagnostics field the app starts sending must be added here.
 */
import * as z from 'zod/mini';
import { FEEDBACK_LIMITS } from './feedbackLimits';

/** Text the browser fills in: cut to `max`, not refused, so a long stack never costs us the crash report. */
const clipped = (max: number) => z.pipe(z.string(), z.transform((text: string) => text.slice(0, max)));

/** The diagnostics' fields over the given text schemas: the endpoint cuts what arrives, the admin reads what is stored whole. */
const diagnosticObject = (fact: z.ZodMiniType<string>, stack: z.ZodMiniType<string>, maxItems = Infinity) => {
    const factList = z.pipe(z.array(fact), z.transform((items: string[]) => items.slice(0, maxItems)));
    return z.object({
        url: fact,
        userAgent: fact,
        appVersion: fact,
        windowSize: z.optional(z.object({ width: z.number(), height: z.number() })),
        connectionType: z.optional(fact),
        sessionDurationSec: z.optional(z.number()),
        devicePixelRatio: z.optional(z.number()),
        hardwareConcurrency: z.optional(z.number()),
        deviceMemory: z.optional(z.number()),
        timezone: z.optional(fact),
        activeLayers: z.optional(factList),
        selectedVehicleId: z.optional(fact),
        selectedStopId: z.optional(fact),
        isFollowing: z.optional(z.boolean()),
        selectedCity: z.optional(fact),
        showVehicles: z.optional(z.boolean()),
        showStops: z.optional(z.boolean()),
        mapBaseStyle: z.optional(fact),
        vehicleFilters: z.optional(factList),
        lineFilter: z.optional(fact),
        theme: z.optional(fact),
        locale: z.optional(fact),
        isPwa: z.optional(z.boolean()),
        gpsEnabled: z.optional(z.boolean()),
        crashInfo: z.optional(z.object({
            errorName: fact,
            errorMessage: fact,
            errorStack: z.optional(stack),
            componentStack: z.optional(stack),
        })),
    });
};

/** Built on first parse: the Worker's cold start never pays for a schema it may not use. */
const diagnosticDataSchema = z.lazy(() => diagnosticObject(
    clipped(FEEDBACK_LIMITS.DIAGNOSTIC_MAX_CHARS),
    clipped(FEEDBACK_LIMITS.STACK_MAX_CHARS),
    FEEDBACK_LIMITS.DIAGNOSTIC_LIST_MAX_ITEMS,
));

/** The payload's object schema, for the app's form to derive its own from. */
export const feedbackPayloadObject = () => z.object({
    type: z.enum(['bug', 'feature_request', 'other', 'crash']),
    message: z.string().check(z.minLength(FEEDBACK_LIMITS.MESSAGE_MIN_CHARS), z.maxLength(FEEDBACK_LIMITS.MESSAGE_MAX_CHARS)),
    email: z.optional(z.union([z.email().check(z.maxLength(FEEDBACK_LIMITS.EMAIL_MAX_CHARS)), z.literal('')])),
    includeDiagnostics: z.boolean(),
    diagnostics: z.optional(diagnosticDataSchema),
    turnstileToken: z.string().check(z.minLength(1), z.maxLength(FEEDBACK_LIMITS.TURNSTILE_TOKEN_MAX_CHARS)),
});

export const feedbackPayloadSchema = z.lazy(feedbackPayloadObject);

export const storedFeedbackSchema = z.lazy(() => z.extend(z.omit(feedbackPayloadObject(), { turnstileToken: true }), {
    id: z.string(),
    timestamp: z.string(),
    ipAddress: z.optional(z.string()),
    // Without the form's limits: a report stored before one was set must stay listed and whole.
    email: z.optional(z.string()),
    diagnostics: z.optional(diagnosticObject(z.string(), z.string())),
}));

export type DiagnosticData = z.infer<typeof diagnosticDataSchema>;
export type FeedbackPayload = z.infer<typeof feedbackPayloadSchema>;
export type StoredFeedback = z.infer<typeof storedFeedbackSchema>;
