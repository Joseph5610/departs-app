import { describe, expect, it } from 'vitest';
import { readInfotext } from './infotexts';

const raw = {
    id: 'it-1',
    priority: 'high',
    display_type: 'inline',
    text: 'Výluka',
    text_en: null,
    related_stops: [{ id: 'U1072Z1P', name: 'Můstek', platform_code: 'A' }, { id: 'U2', name: 'Bez nástupiště' }, null],
    valid_from: '2026-12-19T00:00:00+01:00',
    valid_to: null,
};

describe('readInfotext', () => {
    it('reads an infotext and keeps only its readable related stops', () => {
        expect(readInfotext(raw)).toEqual({
            id: 'it-1',
            priority: 'high',
            display_type: 'inline',
            text: 'Výluka',
            text_en: null,
            related_stops: [{ id: 'U1072Z1P', name: 'Můstek', platform_code: 'A' }],
            valid_from: '2026-12-19T00:00:00+01:00',
            valid_to: null,
        });
    });

    it('falls back to normal priority and general display for unknown values', () => {
        expect(readInfotext({ ...raw, priority: 'urgent', display_type: 5 })).toMatchObject({ priority: 'normal', display_type: 'general' });
    });

    it('drops an infotext missing a required field', () => {
        expect(readInfotext({ ...raw, text: undefined })).toBeNull();
        expect(readInfotext({ ...raw, valid_to: undefined })).toBeNull();
        expect(readInfotext({ ...raw, related_stops: 'U1' })).toBeNull();
    });
});
