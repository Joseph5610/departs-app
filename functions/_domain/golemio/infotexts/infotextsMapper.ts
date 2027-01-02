import { AppInfotext } from "../../../_core/types";
import { GolemioInfotext } from "../../../_feeds/golemio/schemas/infotexts";


/** The infotexts valid now, as `AppInfotext`. */
export function mapInfotexts(data: GolemioInfotext[]): AppInfotext[] {

    const now = new Date();
    const nowMs = now.getTime();

    return data
        .filter(item => {
            const validFrom = new Date(item.valid_from).getTime();
            const validTo = item.valid_to ? new Date(item.valid_to).getTime() : null;

            return nowMs >= validFrom && (validTo === null || nowMs <= validTo);
        })
        .map(item => ({
            id: item.id,
            text: item.text,
            textEn: item.text_en,
            priority: item.priority,
            relatedStopIds: item.related_stops.map(stop => stop.id),
            valid_from: new Date(item.valid_from).toISOString(),
            valid_to: item.valid_to ? new Date(item.valid_to).toISOString() : null
        }));
}
