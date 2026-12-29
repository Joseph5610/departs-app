import { DISRUPTION_PUSH, PUSH } from '../_core/config';
import type { AppAlertsResponse } from '../_core/types';
import { handleRequest, runAlarm, type DisruptionWatchRequest } from '../_domain/disruptions/watchRun';
import { PushWatch } from './PushWatch';

/** One city's subscriptions to disruptions on pinned lines; the watch itself is `disruptions/watchRun.ts`, this wires it to storage, our `/api` and Web Push. */
export class DisruptionWatch extends PushWatch<DisruptionWatchRequest> {
    protected handle(command: DisruptionWatchRequest, now: number): Promise<number> {
        const scope = command.action === 'add' ? `disruptions:${command.city}` : 'disruptions';
        return handleRequest(this.ctx.storage, command, now, this.quota(scope, PUSH.NEW_PER_IP_PER_DAY.disruptions, now));
    }

    async alarm(): Promise<void> {
        const now = Date.now();
        await runAlarm(this.ctx.storage, {
            readAlerts: city => this.readAlerts(city),
            // Without keys the watch keeps running, sending nothing: subscribers survive a bad deploy and lapsed ones are still swept.
            push: this.sender(DISRUPTION_PUSH.DELIVERY, now) ?? (async () => 0),
        }, now);
    }

    private async readAlerts(city: string): Promise<AppAlertsResponse | null> {
        const answer = await this.readApi<AppAlertsResponse>(`/api/${city}/alerts`);
        return answer !== null && answer !== 'missing' && answer.alerts ? answer : null;
    }
}
