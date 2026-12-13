import type { AppAlert, AppAlertsResponse } from '../../../_core/types';
import { derive } from '../../../_core/feed/source';
import { getJihlavaClosures } from '../../../_feeds/jihlava/jihlavaClosuresFeed';
import { JIHLAVA_CONFIG } from '../../../_feeds/jihlava/config';
import type { AlertsUseCase } from '../../useCases';
import { closureAlerts } from './closures';

/** Alerts per closures snapshot, built once however many requests read them. */
const alerts = new WeakMap<object, AppAlert[]>();

/** Jihlava alerts: the closures and events the city draws on its transit map. */
export class JihlavaAlertsService implements AlertsUseCase {
    async getAlerts(): Promise<AppAlertsResponse> {
        const snapshot = await getJihlavaClosures();
        if (!snapshot) return { alerts: [] };
        return { alerts: derive(snapshot, alerts, () => closureAlerts(snapshot.data, JIHLAVA_CONFIG.CLOSURES_LINK)) };
    }
}
