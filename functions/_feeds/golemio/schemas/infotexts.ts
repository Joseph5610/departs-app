import { isFields, str } from '../../../_core/utils/fields';

export interface GolemioInfotext {
    id: string;
    priority: 'low' | 'normal' | 'high';
    display_type: 'inline' | 'general';
    text: string;
    text_en: string | null;
    related_stops: { id: string; name: string; platform_code: string | null }[];
    valid_from: string;
    valid_to: string | null;
}

const PRIORITIES = ['low', 'normal', 'high'] as const;
const DISPLAY_TYPES = ['inline', 'general'] as const;

/** A string or an explicit null; undefined for anything else, a missing key included. */
const strOrNull = (v: unknown): string | null | undefined => (v === null ? null : str(v));

function readRelatedStop(raw: unknown): GolemioInfotext['related_stops'][number] | null {
    if (!isFields(raw)) return null;
    const id = str(raw.id);
    const name = str(raw.name);
    const platformCode = strOrNull(raw.platform_code);
    if (id === undefined || name === undefined || platformCode === undefined) return null;
    return { id, name, platform_code: platformCode };
}

/**
 * One PID infotext, every field type-checked as it is read; null when a required one is missing or of
 * the wrong type. An unknown priority or display type falls back to `normal` and `general`.
 */
export function readInfotext(raw: unknown): GolemioInfotext | null {
    if (!isFields(raw) || !Array.isArray(raw.related_stops)) return null;
    const id = str(raw.id);
    const text = str(raw.text);
    const textEn = strOrNull(raw.text_en);
    const validFrom = str(raw.valid_from);
    const validTo = strOrNull(raw.valid_to);
    if (id === undefined || text === undefined || textEn === undefined || validFrom === undefined || validTo === undefined) return null;

    const relatedStops: GolemioInfotext['related_stops'] = [];
    for (const stop of raw.related_stops) {
        const read = readRelatedStop(stop);
        if (read) relatedStops.push(read);
    }
    return {
        id,
        priority: PRIORITIES.find(p => p === raw.priority) ?? 'normal',
        display_type: DISPLAY_TYPES.find(t => t === raw.display_type) ?? 'general',
        text,
        text_en: textEn,
        related_stops: relatedStops,
        valid_from: validFrom,
        valid_to: validTo,
    };
}
