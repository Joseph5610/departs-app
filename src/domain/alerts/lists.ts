import { getOrCreate } from '@/lib/memoize';
import type { RSSItem, Infotext } from '@/types';
import { routeTypeRank } from '@/domain/routes/routeType';
import { foldDiacritics } from '@shared/text';
import { FRONTEND_CITIES_CONFIG } from '@/config/cities';

/**
 * Whether an alert priority (RSS string or GTFS-RT numeric code) is high.
 */
export const isHighPriorityAlert = (priority: string | undefined | null): boolean =>
    priority === 'high' || priority === '1';

/** Whether an alert is a disruption now: an incident that has started, not ended and is not a stale leftover. */
const isCurrentIncident = (alert: RSSItem): boolean => alert.type === 'incident' && !!alert.isActive && !alert.isStale;

/** How many of the alerts are disruptions now, the count the alerts buttons badge. */
export const countIncidents = (alerts: readonly RSSItem[] | undefined): number =>
    alerts?.filter(isCurrentIncident).length ?? 0;

/** Listing order by timing: current alerts, then upcoming (or ended) ones, stale incidents last. */
const timingRank = (alert: RSSItem): number => (alert.isStale ? 2 : alert.isActive ? 0 : 1);

/** Which alerts the alerts list shows. */
export type AlertFilterMode = 'all' | 'incident' | 'exclusion';

export interface AlertSection {
    mode: string;
    items: RSSItem[];
}

/** The mode an alert is listed under: its first line's, trolleybuses with buses, `other` without lines. */
const getTransportMode = (item: RSSItem): string => {
    if (!item.resolvedLines || item.resolvedLines.length === 0) return 'other';

    for (const meta of item.resolvedLines) {
        const type = meta.type;
        
        if (type === 'trolleybus') return 'bus';
        if (!type || type === 'unknown') continue;

        return type;
    }

    return 'other';
};

/**
 * The alerts list: filtered by type and a search over title, description and line names, grouped by mode
 * in mode order; within a mode incidents first, then current, upcoming and stale ones, then high priority.
 */
export const alertSections = (alerts: RSSItem[], filterMode: AlertFilterMode, searchQuery: string): AlertSection[] => {
    const q = foldDiacritics(searchQuery.trim());
    const filtered = alerts.filter(item => {
        if (filterMode === 'incident' && item.type !== 'incident') return false;
        if (filterMode === 'exclusion' && item.type !== 'exclusion') return false;

        if (q) {
            const matchesTitle = foldDiacritics(item.title).includes(q);
            const matchesDesc = item.description ? foldDiacritics(item.description).includes(q) : false;
            const matchesLine = item.resolvedLines?.some((m) => foldDiacritics(m.name).includes(q));
            if (!matchesTitle && !matchesDesc && !matchesLine) return false;
        }
        return true;
    });

    const groupedMap = new Map<string, RSSItem[]>();
    filtered.forEach(item => {
        const mode = getTransportMode(item);
        getOrCreate(groupedMap, mode, (): RSSItem[] => []).push(item);
    });

    const sortedGroups = [...groupedMap].sort(([a], [b]) => routeTypeRank(a) - routeTypeRank(b));

    return sortedGroups.map(([mode, groupItems]) => {
        groupItems.sort((a, b) => {
            if (a.type === 'incident' && b.type !== 'incident') return -1;
            if (a.type !== 'incident' && b.type === 'incident') return 1;

            const byTiming = timingRank(a) - timingRank(b);
            if (byTiming !== 0) return byTiming;

            return Number(isHighPriorityAlert(b.priority)) - Number(isHighPriorityAlert(a.priority));
        });
        return { mode, items: groupItems };
    });
};

/** The active alerts naming `routeName` among their lines, high priority first. */
export const alertsForLine = (alerts: RSSItem[], routeName: string): RSSItem[] => {
    const upperRouteName = routeName.toUpperCase();
    return alerts
        .filter(item => item.isActive && item.resolvedLines?.some((m) => m.name.toUpperCase() === upperRouteName))
        .sort((a, b) => Number(isHighPriorityAlert(b.priority)) - Number(isHighPriorityAlert(a.priority)));
};

/**
 * The current incidents on any of `lineNames` (compared case-insensitively), high priority first:
 * what the home sheet raises as disruptions on the rider's own lines.
 */
export const incidentsOnLines = (alerts: readonly RSSItem[] | undefined, lineNames: ReadonlySet<string>): RSSItem[] => {
    if (!alerts || lineNames.size === 0) return [];
    const names = new Set([...lineNames].map(n => n.toUpperCase()));
    return alerts
        .filter(item => isCurrentIncident(item) && item.resolvedLines?.some(m => names.has(m.name.toUpperCase())))
        .sort((a, b) => Number(isHighPriorityAlert(b.priority)) - Number(isHighPriorityAlert(a.priority)));
};

/** Stop notices posted for any of `stopIds`. */
export const noticesForStops = (infotexts: Infotext[], stopIds: string[]): Infotext[] => {
    const ids = new Set(stopIds);
    return infotexts.filter(info => info.relatedStopIds.some(id => ids.has(id)));
};

const PRIORITY_RANK: Record<Infotext['priority'], number> = { high: 0, normal: 1, low: 2 };
const byPriority = (a: Infotext, b: Infotext) => PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority];

/** What a stop's board shows of its notices: those shown whole, and the platforms holding the rest with their top priority. */
export interface BoardNotices {
    shown: Infotext[];
    /** Codes of the platforms with notices of their own, in natural order (`2` before `10`). */
    platformCodes: string[];
    /** The most urgent priority among those platforms' notices. */
    platformPriority: Infotext['priority'];
}

/**
 * The notices a stop's board shows. A plain stop shows all of them; a station (`platformCodes` maps each platform
 * id to its code) shows its own, and a notice posted for a coded platform only names that platform, each read on
 * its own board. Notices for the station itself or a platform without a code are shown whole.
 */
export const boardNotices = (
    infotexts: Infotext[],
    stopIds: string[],
    platformCodes: ReadonlyMap<string, string> | null,
): BoardNotices => {
    if (!platformCodes) return { shown: noticesForStops(infotexts, stopIds), platformCodes: [], platformPriority: 'low' };
    const ids = new Set(stopIds);
    const shown = new Set<Infotext>();
    const codes = new Set<string>();
    let platformPriority: Infotext['priority'] = 'low';
    for (const info of infotexts) {
        for (const id of info.relatedStopIds) {
            if (!ids.has(id)) continue;
            const code = platformCodes.get(id);
            if (!code) { shown.add(info); continue; }
            codes.add(code);
            if (PRIORITY_RANK[info.priority] < PRIORITY_RANK[platformPriority]) platformPriority = info.priority;
        }
    }
    return {
        shown: [...shown].sort(byPriority),
        platformCodes: [...codes].sort((a, b) => a.localeCompare(b, undefined, { numeric: true })),
        platformPriority,
    };
};

/** A notice's text in the UI language: English where the notice has it, Czech otherwise. */
export const noticeText = (info: Infotext, language: string | undefined): string =>
    language === 'en' && info.textEn ? info.textEn : info.text;

/** The notice a rotation showing each of `notices` for `periodMs` in turn shows at `now`, with its place; null when none. */
export const rotatingNotice = (notices: Infotext[], now: number, periodMs: number): { notice: Infotext; index: number } | null => {
    if (notices.length === 0) return null;
    const index = Math.floor(now / periodMs) % notices.length;
    return { notice: notices[index], index };
};

/** Notices whose validity window holds `now`; one without an end stays valid. */
export const activeNotices = (notices: Infotext[], now: number): Infotext[] =>
    notices.filter(info => Date.parse(info.valid_from) <= now && (!info.valid_to || Date.parse(info.valid_to) > now));

/** The networks whose alerts can be read here: the selected region's, those in view, and the open one (`chosen`); only the ones with a feed. */
export const alertNetworks = (selectedCity: string, inView: readonly string[], chosen: string | null): string[] =>
    [...new Set([selectedCity, ...inView, ...(chosen ? [chosen] : [])])].filter(city => FRONTEND_CITIES_CONFIG[city]?.hasAlerts);
