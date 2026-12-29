import { getCity, getCityConfig } from "../../_cities";
import { pushRoute } from "../../_cities/pushRoute";
import type { DisruptionWatchRequest } from "../../_domain/disruptions/watchRun";

/** Starts, updates or stops pushes of new disruptions on a device's pinned lines, in the city's `DisruptionWatch` Durable Object. */
export const onRequestPost = pushRoute({
    watches: env => env.DISRUPTION_WATCH,
    isOffered: city => Boolean(getCity(city) && getCityConfig(city)?.hasAlerts),
    schema: async () => (await import("../../_core/push/pushSchemas")).disruptionPushRequestSchema,
    toWatch: (body, { city, ip, navigate }) => {
        const command: DisruptionWatchRequest = body.action === 'add'
            ? { action: 'add', city, ip, subscriber: { subscription: body.subscription, lines: body.lines, title: body.title, navigate: navigate(body.path) } }
            : { action: 'remove', endpoint: body.endpoint };
        return { name: city, command };
    },
});
