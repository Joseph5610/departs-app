import type { AppAlert } from '../../../_core/types';
import type { JihlavaClosure } from '../../../_feeds/jihlava/jihlavaClosuresFeed';
import { JIHLAVA_CONFIG } from '../../../_feeds/jihlava/config';

/** "Linka H", "Linky B a F", "linky 3, 5 a C": the line names a closure's text lists after the word. */
const LINES_PHRASE = /\blink[ay]\s+((?:[A-ZŠ]\d?|\d{1,2})(?:\s*(?:,|\ba\b|\bi\b)\s*(?:[A-ZŠ]\d?|\d{1,2}))*)(?![\p{L}\p{N}])/giu;
const LINE_NAME = /[A-ZŠ]\d?|\d{1,2}/gu;

/** The line names a closure's text mentions, in order and once each; undefined when it names none. */
export function closureLines(text: string | null): string[] | undefined {
    if (!text) return undefined;
    const names = new Set<string>();
    for (const phrase of text.matchAll(LINES_PHRASE)) {
        for (const name of phrase[1]!.replace(/\b[ai]\b/g, ' ').matchAll(LINE_NAME)) names.add(name[0].toUpperCase());
    }
    return names.size > 0 ? [...names] : undefined;
}

const keyOf = (text: string): string => text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
const longest = (values: readonly string[]): string | null => values.reduce<string | null>((best, v) => (best === null || v.length > best.length ? v : best), null);
const toIso = (ms: number | null): string | null => (ms === null ? null : new Date(ms).toISOString());

/**
 * One alert per closure. The city draws a closure as points and lines, some with the notice and some with only
 * a title, so features sharing their dates and either their title or their notice are one closure.
 */
export function closureAlerts(closures: readonly JihlavaClosure[], link: string): AppAlert[] {
    // Union-find over features: a feature sharing a key with two groups joins them.
    const parent = closures.map((_, i) => i);
    const root = (i: number): number => (parent[i] === i ? i : (parent[i] = root(parent[i]!)));
    const firstWithKey = new Map<string, number>();
    closures.forEach((closure, i) => {
        const window = `${closure.from}|${closure.to}`;
        const keys = [`${window}|title:${keyOf(closure.title)}`, ...(closure.text ? [`${window}|text:${keyOf(closure.text)}`] : [])];
        for (const key of keys) {
            const other = firstWithKey.get(key);
            if (other === undefined) firstWithKey.set(key, i);
            else parent[root(i)] = root(other);
        }
    });
    const byRoot = new Map<number, JihlavaClosure[]>();
    closures.forEach((closure, i) => {
        const r = root(i);
        const group = byRoot.get(r);
        if (group) group.push(closure);
        else byRoot.set(r, [closure]);
    });
    const groups = [...byRoot.values()];
    return groups.map((members): AppAlert => {
        const first = members[0]!;
        const description = longest(members.flatMap(m => (m.text ? [m.text] : [])));
        const location = members.find(m => m.location)?.location ?? undefined;
        return {
            type: 'exclusion',
            title: longest(members.map(m => m.title))!,
            description,
            link,
            valid_from: toIso(first.from),
            valid_to: toIso(first.to),
            guid: `closure_${first.id}`,
            priority: 'normal',
            lines: closureLines(description),
            effect: JIHLAVA_CONFIG.CLOSURE_EFFECTS.get(first.kind.toLowerCase()),
            ...(location ? { location } : {}),
        };
    });
}
