import { PUSH, RIDE_PUSH } from '../_core/config';
import type { AppVehicleDetail } from '../_core/types';
import { handleRequest, runAlarm, type RideWatchRequest } from '../_domain/rides/watchRun';
import { PushWatch } from './PushWatch';

/** One trip's riders, every device on it; the watch itself is `rides/watchRun.ts`, this wires it to storage, our `/api` and Web Push. */
export class RideWatch extends PushWatch<RideWatchRequest> {
    protected handle(command: RideWatchRequest, now: number): Promise<number> {
        // Counted over all trips and cities: each trip's watch reads its detail for hours, whichever it is.
        return handleRequest(this.ctx.storage, command, now, this.quota('ride', PUSH.NEW_PER_IP_PER_DAY.ride, now));
    }

    async alarm(): Promise<void> {
        const now = Date.now();
        const push = this.sender(RIDE_PUSH.DELIVERY, now);
        if (!push) return this.ctx.storage.deleteAll();
        await runAlarm(this.ctx.storage, {
            readDetail: trip => this.readApi<AppVehicleDetail>(`/api/${trip.city}/vehicle-detail`, { tripId: trip.tripId }),
            push,
        }, now);
    }
}
