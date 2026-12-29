/** Entry of the `departs-ride-push` Worker (`workers/ride-push/wrangler.toml`): only hosts the Durable Objects; Pages reaches the two watches through bindings, they reach `PushQuota`. */
export { RideWatch } from './RideWatch';
export { DisruptionWatch } from './DisruptionWatch';
export { PushQuota } from './PushQuota';

export default {
    fetch: () => new Response('Not found', { status: 404 }),
} satisfies ExportedHandler;
