import { createErrorResponse } from "../../_core/apiUtils";
import { getCity } from "../../_cities";
import { pushRoute } from "../../_cities/pushRoute";
import type { RideWatchRequest } from "../../_domain/rides/watchRun";
import { RIDE_PUSH } from "../../_core/config";
import { TRIP_RULES } from "../../../shared/rides";

/** Starts or stops ride-mode push for one subscription, in the trip's `RideWatch` Durable Object. */
export const onRequestPost = pushRoute({
    watches: env => env.RIDE_WATCH,
    isOffered: city => Boolean(getCity(city)),
    schema: async () => (await import("../../_core/push/pushSchemas")).ridePushRequestSchema,
    toWatch: (body, { city, ip, navigate }) => {
        // One watch per trip, whatever vehicle a device knew: it finds the vehicle itself, so every rider reads the same detail.
        const name = `${city}:${body.tripId}`;
        if (body.action === 'remove') return { name, command: { action: 'remove', endpoint: body.endpoint } satisfies RideWatchRequest };

        const board = body.board ?? null;
        // Nothing to alert, or a boarding stop not within the hours ahead the timetable comparison covers.
        if (body.exitSequence === null && board?.leadMin == null) return createErrorResponse('Nothing to alert.', 400);
        if (board && (board.scheduledMs < Date.now() - RIDE_PUSH.MAX_AGE_MS || board.scheduledMs > Date.now() + TRIP_RULES.TIMETABLE_AHEAD_MS)) {
            return createErrorResponse('Departure is out of range.', 400);
        }
        const command: RideWatchRequest = {
            action: 'add',
            trip: { city, tripId: body.tripId },
            ip,
            rider: { subscription: body.subscription, exitSequence: body.exitSequence, board, texts: body.texts, navigate: navigate(body.path) },
        };
        return { name, command };
    },
});
