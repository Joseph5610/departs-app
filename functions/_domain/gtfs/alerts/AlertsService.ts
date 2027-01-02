import type { AppAlertsResponse } from "../../../_core/types";
import type { CityConfig } from '../../../_core/cityConfig';
import { derive } from '../../../_core/feed/source';
import { getGtfsRtAlerts } from '../../../_feeds/gtfs/gtfsRtAlerts';
import type { AlertsMapper } from './alertsMapper';
import { UpstreamError } from '../../../_core/errors';
import { ERROR_MESSAGES } from '../../../_core/config';
import type { AlertsUseCase } from '../../useCases';

/** Mapped alerts per alerts snapshot, so mapping runs once per snapshot rather than per request. */
const mapped = new WeakMap<object, AppAlertsResponse>();

export class AlertsService implements AlertsUseCase {
    constructor(public readonly city: CityConfig, private mapper: AlertsMapper) {}

    async getAlerts(): Promise<AppAlertsResponse> {
        const snapshot = await getGtfsRtAlerts(this.city);
        if (!snapshot) throw new UpstreamError(ERROR_MESSAGES.RSS_FEED_ERROR);
        return derive(snapshot, mapped, () => ({ alerts: this.mapper.mapAlerts(snapshot.data) }));
    }
}
