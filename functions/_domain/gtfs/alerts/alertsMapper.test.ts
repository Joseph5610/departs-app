import { describe, expect, it } from 'vitest';
import type * as GtfsRt from '../../../_core/gtfsRtTypes';
import { createGtfsAlertsMapper } from './alertsMapper';

const typeOf = (alert: GtfsRt.IAlert) =>
    createGtfsAlertsMapper().mapAlerts([{ id: 'a', alert: { headerText: { translation: [{ text: 'Omezení' }] }, ...alert } }])[0]?.type;

describe('GTFS alert type', () => {
    it('lists a detour or a moved stop as an exclusion', () => {
        expect(typeOf({ effect: 4 })).toBe('exclusion');
        expect(typeOf({ effect: 9 })).toBe('exclusion');
    });

    // IDZK, Fryšták: reduced service for a year of square works.
    it('lists anything caused by construction or maintenance as an exclusion', () => {
        expect(typeOf({ effect: 2, cause: 10 })).toBe('exclusion');
        expect(typeOf({ effect: 2, cause: 9 })).toBe('exclusion');
    });

    it('lists other disruptions as incidents', () => {
        expect(typeOf({ effect: 2, cause: 6 })).toBe('incident');
        expect(typeOf({ effect: 3, cause: 1 })).toBe('incident');
    });
});
