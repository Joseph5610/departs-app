import * as GtfsRt from '../../../_core/gtfsRtTypes';
import { createGtfsAlertsMapper, type AlertsMapper } from '../../gtfs/alerts/alertsMapper';
import type { AppAlert } from '../../../_core/types';

function parseExtensions(alert: GtfsRt.IAlert, appAlert: AppAlert): void {
    const translation = alert.causeDetail?.translation;
    if (!translation) return;

    const causeDetail: { cs?: string, en?: string } = {};
    for (const t of translation) {
        if (t.language?.startsWith('cs')) {
            causeDetail.cs = t.text;
        } else if (t.language?.startsWith('en')) {
            causeDetail.en = t.text;
        }
    }
    if (!causeDetail.cs && translation[0]) {
        causeDetail.cs = translation[0].text;
    }
    appAlert.causeDetail = causeDetail;
}

/**
 * The GTFS-RT alerts mapper extended with PID's `causeDetail` translations.
 */
export function createPidAlertsMapper(): AlertsMapper {
    return createGtfsAlertsMapper({ parseExtensions });
}
