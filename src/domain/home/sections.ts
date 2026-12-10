import type { HomeSectionId, HomeSectionSetting } from '@/types';

/**
 * The stored home layout made usable: unknown and repeated sections dropped, sections it lacks appended shown,
 * in the order of `known`. `stored` itself when it is already complete.
 */
export const homeLayout = (stored: readonly { id: string; isHidden: boolean }[], known: readonly HomeSectionId[]): readonly HomeSectionSetting[] => {
    const knownSet = new Set<string>(known);
    const seen = new Set<string>();
    const kept = stored.filter((entry): entry is HomeSectionSetting => {
        if (!knownSet.has(entry.id) || seen.has(entry.id)) return false;
        seen.add(entry.id);
        return true;
    });
    const missing = known.filter(id => !seen.has(id)).map((id): HomeSectionSetting => ({ id, isHidden: false }));
    if (missing.length === 0 && kept.length === stored.length) return stored as readonly HomeSectionSetting[];
    return [...kept, ...missing];
};
