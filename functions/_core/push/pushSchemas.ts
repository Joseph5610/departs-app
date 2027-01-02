import * as z from 'zod/mini';
import { DISRUPTION_PROTOCOL, type DisruptionRegistration } from '../../../shared/alerts';
import { RIDE_PROTOCOL, type RideRegistration } from '../../../shared/rides';
import { PUSH_SERVICE_HOSTS } from '../config';

/** A validator for every field the app registers with, so neither side can rename or retype one alone. */
type FieldsOf<Registration> = { [Field in keyof Registration]: z.ZodMiniType<Registration[Field] | undefined> };

const isPushEndpoint = (value: string): boolean => {
    try {
        const url = new URL(value);
        return url.protocol === 'https:' && PUSH_SERVICE_HOSTS.some(host => host.test(url.hostname));
    } catch {
        return false;
    }
};

/** A push subscription's endpoint at one of the known push services. */
const endpointSchema = z.string().check(z.maxLength(1024), z.refine(isPushEndpoint));
const textSchema = z.object({ title: z.string().check(z.maxLength(120)), body: z.string().check(z.maxLength(200)) });
const idSchema = z.string().check(z.minLength(1), z.maxLength(200));
/** A browser's push subscription, as `PushSubscription.toJSON()` gives it. */
const subscriptionSchema = z.object({
    endpoint: endpointSchema,
    // A P-256 point (65 bytes) and a 16-byte secret, base64url.
    keys: z.object({ p256dh: z.string().check(z.regex(/^[A-Za-z0-9_-]{87}={0,1}$/)), auth: z.string().check(z.regex(/^[A-Za-z0-9_-]{22}(==)?$/)) }),
});
/** A trip's page in the app (`paths.trip`), opened from the notification. */
const tripPathSchema = z.string().check(z.maxLength(400), z.regex(/^\/[a-z0-9-]+\/trip\/[A-Za-z0-9%._~-]+(\/[A-Za-z0-9%._~-]+)?$/));
const sequenceSchema = z.number().check(z.int(), z.nonnegative(), z.maximum(10_000));

const boardSchema = z.object({
    sequence: sequenceSchema,
    /** Timetable departure from the boarding stop, epoch ms. */
    scheduledMs: z.number().check(z.int(), z.positive()),
    leadMin: z.nullable(z.number().check(z.int(), z.minimum(1), z.maximum(RIDE_PROTOCOL.MAX_LEAD_MIN))),
});

const rideFields = {
    tripId: idSchema,
    exitSequence: z.nullable(sequenceSchema),
    board: z.optional(z.nullable(boardSchema)),
    texts: z.object({ next: z.optional(textSchema), arrived: z.optional(textSchema), soon: z.optional(textSchema), cancelled: z.optional(textSchema) }),
    path: tripPathSchema,
} satisfies FieldsOf<RideRegistration>;

/**
 * Body of `POST /api/[city]/ride`: watch a trip for a push subscription (an alert before its exit and/or before it
 * leaves the rider's stop), or stop. An app predating My trip sends an exit only, with `next`/`arrived` texts.
 */
export const ridePushRequestSchema = z.discriminatedUnion('action', [
    z.object({
        action: z.literal('add'),
        subscription: subscriptionSchema,
        ...rideFields,
    }),
    z.object({
        action: z.literal('remove'),
        tripId: idSchema,
        endpoint: endpointSchema,
    }),
]);

const keySchema = z.string().check(z.minLength(1), z.maxLength(100));
const lineSchema = z.object({
    name: z.string().check(z.minLength(1), z.maxLength(40)),
    keys: z.array(keySchema).check(z.minLength(1), z.maxLength(DISRUPTION_PROTOCOL.MAX_KEYS_PER_LINE)),
});
/** The city's home in the app (`paths.city`), opened from the notification. */
const cityPathSchema = z.string().check(z.maxLength(40), z.regex(/^\/[a-z0-9-]+$/));

const disruptionFields = {
    lines: z.array(lineSchema).check(z.minLength(1), z.maxLength(DISRUPTION_PROTOCOL.MAX_LINES)),
    title: z.string().check(z.minLength(1), z.maxLength(120)),
    path: cityPathSchema,
} satisfies FieldsOf<DisruptionRegistration>;

/** Body of `POST /api/[city]/disruptions`: push new disruptions on these pinned lines to a subscription, or stop. */
export const disruptionPushRequestSchema = z.discriminatedUnion('action', [
    z.object({
        action: z.literal('add'),
        subscription: subscriptionSchema,
        ...disruptionFields,
    }),
    z.object({
        action: z.literal('remove'),
        endpoint: endpointSchema,
    }),
]);
