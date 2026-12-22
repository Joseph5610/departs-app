import type { AppAlert } from '../../../_core/types';
import type { RssItem } from '../../../_core/utils/rssItems';
import { alertTextFromHtml } from '../../../_core/utils/alertTextFormatter';
import { zonedLocalToEpochMs } from '../../../_core/utils/time';

const VALIDITY = 'Platnost:';
const LINES = 'Dotčené linky:';
const DATE = /(\d{1,2})\.\s*(\d{1,2})\.\s*(\d{4})/;
/** The RSS's words for the GTFS-RT causes and effects `defaultParseIsDetour` calls planned. */
const PLANNED_CATEGORY = /^(stavební|objížďka|údržba|přesun|výluka|uzavírka)/i;
/** The words for its unplanned causes and effects. */
const INCIDENT_CATEGORY = /^(nehoda|mimořádn|porucha|technick|zpoždění|stávka|počasí|polic|zdravotn)/i;

/** The instant `time` strikes on a `13. 12. 2026` day in the city's zone; null without a date. */
function instantOn(text: string | undefined, time: string, timezone: string): string | null {
    const date = DATE.exec(text ?? '');
    if (!date) return null;
    const [, day, month, year] = date;
    const ms = zonedLocalToEpochMs(`${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')} ${time}`, timezone);
    return ms === null ? null : new Date(ms).toISOString();
}

/** The first and last day of a validity: `a – b`, `od a`, `do b`, or a lone date that is both. */
function validityEnds(validity: string): [from: string | undefined, to: string | undefined] {
    if (/[–-]/.test(validity)) {
        const [from, to] = validity.split(/[–-]/);
        return [from, to];
    }
    if (/^\s*od\s/i.test(validity)) return [validity, undefined];
    if (/^\s*do\s/i.test(validity)) return [undefined, validity];
    return [validity, validity];
}

/** A description split into its text and the `Platnost:` / `Dotčené linky:` rows the feed closes it with; the same words higher up are text. */
function splitClosingRows(description: string): { text: string; validity: string; lines: string } {
    const rows = description.trimEnd().split('\n');
    const takeLast = (label: string) => (rows.at(-1)?.startsWith(label) ? rows.pop()!.slice(label.length) : '');
    const lines = takeLast(LINES);
    const validity = takeLast(VALIDITY);
    return { text: rows.join('\n'), validity, lines };
}

/** Only a category that names one makes an incident, as incidents are pushed; an unknown category stays an exclusion. */
const isIncident = ({ categories = [] }: RssItem): boolean =>
    categories.some(category => INCIDENT_CATEGORY.test(category)) && !categories.some(category => PLANNED_CATEGORY.test(category));

/** IDZK's RSS items as alerts. Lines stay names, which `resolveLine` knows. */
export function mapIdzkExclusions(items: readonly RssItem[], timezone: string): AppAlert[] {
    return items.map((item): AppAlert => {
        const { text, validity, lines } = splitClosingRows(item.description ?? '');
        const [from, to] = validityEnds(validity);
        const names = lines.split(',').map(line => line.trim()).filter(Boolean);
        return {
            type: isIncident(item) ? 'incident' : 'exclusion',
            title: item.title ?? '',
            description: alertTextFromHtml(text),
            link: item.link ?? '',
            valid_from: instantOn(from, '00:00:00', timezone),
            valid_to: instantOn(to, '23:59:59', timezone),
            guid: item.guid ?? undefined,
            priority: 'normal',
            lines: names.length > 0 ? names : undefined,
        };
    });
}

/** The RT alerts plus the exclusions they lack; both feeds share guids. The same array when nothing is added. */
export function withMissingExclusions(alerts: AppAlert[], exclusions: readonly AppAlert[]): AppAlert[] {
    const known = new Set(alerts.map(alert => alert.guid));
    const missing = exclusions.filter(exclusion => !known.has(exclusion.guid));
    return missing.length === 0 ? alerts : [...alerts, ...missing];
}
