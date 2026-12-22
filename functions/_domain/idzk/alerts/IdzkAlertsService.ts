import type { AppAlert, AppAlertsResponse, CityRequestContext } from '../../../_core/types';
import { derive, snapshotWithin, type Snapshot } from '../../../_core/feed/source';
import type { RssItem } from '../../../_core/utils/rssItems';
import { getIdzkExclusions } from '../../../_feeds/idzk/exclusions';
import { IDZK_CONFIG } from '../../../_feeds/idzk/config';
import type { AlertsUseCase } from '../../useCases';
import { mapIdzkExclusions, withMissingExclusions } from './exclusions';

/** The last RSS snapshot read, served when a re-read outlasts the wait. */
let lastRead: Snapshot<RssItem[]> | null = null;

/** Mapped exclusions per RSS snapshot, so texts are parsed once per read rather than per request. */
const mapped = new WeakMap<object, { exclusions: AppAlert[] }>();

/** IDZK alerts: the GTFS-RT alerts, plus the RSS exclusions they leave out when those can be read. */
export class IdzkAlertsService implements AlertsUseCase {
    constructor(private readonly rt: AlertsUseCase, private readonly timezone: string) {}

    async getAlerts(ctx: CityRequestContext): Promise<AppAlertsResponse> {
        const [response, read] = await Promise.all([
            this.rt.getAlerts(ctx),
            snapshotWithin(ctx, getIdzkExclusions(), IDZK_CONFIG.EXCLUSIONS_WAIT_MS),
        ]);
        lastRead = read ?? lastRead;
        const snapshot = lastRead;
        if (!snapshot || Date.now() - snapshot.fetchedAt > IDZK_CONFIG.EXCLUSIONS_MAX_AGE_S * 1000) return { ...response, is_partial: true };
        const { exclusions } = derive(snapshot, mapped, () => ({ exclusions: mapIdzkExclusions(snapshot.data, this.timezone) }));
        return { alerts: withMissingExclusions(response.alerts, exclusions) };
    }
}
