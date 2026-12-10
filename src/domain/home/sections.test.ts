import { describe, expect, it } from 'vitest';
import type { HomeSectionId } from '@/types';
import { homeLayout } from './index';

const KNOWN: HomeSectionId[] = ['disruptions', 'favorites', 'nearby', 'network'];

describe('homeLayout', () => {
    it('keeps a complete layout as stored, the same list', () => {
        const stored = [
            { id: 'nearby', isHidden: false }, { id: 'favorites', isHidden: true },
            { id: 'network', isHidden: false }, { id: 'disruptions', isHidden: true },
        ];

        expect(homeLayout(stored, KNOWN)).toBe(stored);
    });

    it('appends sections the stored layout lacks, shown, in their default order', () => {
        expect(homeLayout([{ id: 'network', isHidden: true }], KNOWN)).toEqual([
            { id: 'network', isHidden: true },
            { id: 'disruptions', isHidden: false }, { id: 'favorites', isHidden: false }, { id: 'nearby', isHidden: false },
        ]);
    });

    it('drops unknown and repeated sections, keeping the first of each', () => {
        const layout = homeLayout([
            { id: 'weather', isHidden: false }, { id: 'nearby', isHidden: true }, { id: 'nearby', isHidden: false },
            { id: 'favorites', isHidden: false }, { id: 'disruptions', isHidden: false }, { id: 'network', isHidden: false },
        ], KNOWN);

        expect(layout.map(section => [section.id, section.isHidden])).toEqual([
            ['nearby', true], ['favorites', false], ['disruptions', false], ['network', false],
        ]);
    });
});
