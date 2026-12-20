/**
 * The feedback form's body, as the app sends it and the endpoint validates and stores it in KV.
 * Unknown keys are stripped, so a diagnostics field the app starts sending must be added here.
 */
import * as z from 'zod/mini';

export const FEEDBACK_LIMITS = {
    MESSAGE_MIN_CHARS: 5,
    MESSAGE_MAX_CHARS: 2000,
};

/** Built on first parse: the Worker's cold start never pays for a schema it may not use. */
const diagnosticDataSchema = z.lazy(() => z.object({
    url: z.string(),
    userAgent: z.string(),
    appVersion: z.string(),
    windowSize: z.optional(z.object({ width: z.number(), height: z.number() })),
    connectionType: z.optional(z.string()),
    sessionDurationSec: z.optional(z.number()),
    devicePixelRatio: z.optional(z.number()),
    hardwareConcurrency: z.optional(z.number()),
    deviceMemory: z.optional(z.number()),
    timezone: z.optional(z.string()),
    activeLayers: z.optional(z.array(z.string())),
    selectedVehicleId: z.optional(z.string()),
    selectedStopId: z.optional(z.string()),
    isFollowing: z.optional(z.boolean()),
    selectedCity: z.optional(z.string()),
    showVehicles: z.optional(z.boolean()),
    showStops: z.optional(z.boolean()),
    mapBaseStyle: z.optional(z.string()),
    vehicleFilters: z.optional(z.array(z.string())),
    lineFilter: z.optional(z.string()),
    theme: z.optional(z.string()),
    locale: z.optional(z.string()),
    isPwa: z.optional(z.boolean()),
    gpsEnabled: z.optional(z.boolean()),
    crashInfo: z.optional(z.object({
        errorName: z.string(),
        errorMessage: z.string(),
        errorStack: z.optional(z.string()),
        componentStack: z.optional(z.string()),
    })),
}));

/** The payload's object schema, for the app's form to derive its own from. */
export const feedbackPayloadObject = () => z.object({
    type: z.enum(['bug', 'feature_request', 'other', 'crash']),
    message: z.string().check(z.minLength(FEEDBACK_LIMITS.MESSAGE_MIN_CHARS), z.maxLength(FEEDBACK_LIMITS.MESSAGE_MAX_CHARS)),
    email: z.optional(z.union([z.email(), z.literal('')])),
    includeDiagnostics: z.boolean(),
    diagnostics: z.optional(diagnosticDataSchema),
    turnstileToken: z.string().check(z.minLength(1)),
});

export const feedbackPayloadSchema = z.lazy(feedbackPayloadObject);

export const storedFeedbackSchema = z.lazy(() => z.extend(z.omit(feedbackPayloadObject(), { turnstileToken: true }), {
    id: z.string(),
    timestamp: z.string(),
    ipAddress: z.optional(z.string()),
}));

export type DiagnosticData = z.infer<typeof diagnosticDataSchema>;
export type FeedbackPayload = z.infer<typeof feedbackPayloadSchema>;
export type StoredFeedback = z.infer<typeof storedFeedbackSchema>;
