import type { AppAlert } from '../../../_core/types';
import type { RssItem } from '../../../_core/utils/rssItems';
import { alertTextFromHtml } from '../../../_core/utils/alertTextFormatter';
import { zonedLocalToEpochMs } from '../../../_core/utils/time';

const VALIDITY = /^Platnost:(.*)$/m;
const LINES = /^Dotčené linky:(.*)$/m;
const DATE = /(\d{1,2})\.\s*(\d{1,2})\.\s*(\d{4})/;

/** The instant `time` strikes on a `13. 12. 2026` day in the city's zone; null without a date. */
function instantOn(text: string | undefined, time: string, timezone: string): string | null {
    const date = DATE.exec(text ?? '');
    if (!date) return null;
    const [, day, month, year] = date;
    const ms = zonedLocalToEpochMs(`${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')} ${time}`, timezone);
    return ms === null ? null : new Date(ms).toISOString();
}

/**
 * IDZK's RSS exclusions as alerts. The feed states validity and lines only as the description's closing
 * `Platnost:` and `Dotčené linky:` rows, which leave the text; lines stay names, which `resolveLine` knows.
 */
export function mapIdzkExclusions(items: readonly RssItem[], timezone: string): AppAlert[] {
    return items.map((item): AppAlert => {
        const text = item.description ?? '';
        const [from, to] = VALIDITY.exec(text)?.[1].split(/[–-]/) ?? [];
        const lines = LINES.exec(text)?.[1].split(',').map(line => line.trim()).filter(Boolean) ?? [];
        return {
            type: 'exclusion',
            title: item.title ?? '',
            description: alertTextFromHtml(text.replace(VALIDITY, '').replace(LINES, '')),
            link: item.link ?? '',
            valid_from: instantOn(from, '00:00:00', timezone),
            valid_to: instantOn(to, '23:59:59', timezone),
            guid: item.guid ?? undefined,
            priority: 'normal',
            lines: lines.length > 0 ? lines : undefined,
        };
    });
}

/** The RT alerts plus the exclusions they lack; both feeds share guids. The same array when nothing is added. */
export function withMissingExclusions(alerts: AppAlert[], exclusions: readonly AppAlert[]): AppAlert[] {
    const known = new Set(alerts.map(alert => alert.guid));
    const missing = exclusions.filter(exclusion => !known.has(exclusion.guid));
    return missing.length === 0 ? alerts : [...alerts, ...missing];
}
