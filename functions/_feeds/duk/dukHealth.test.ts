import { describe, expect, it } from 'vitest';
import { missingSources } from './dukHealth';

describe('missingSources', () => {
    it('names the known sources Portabo reports down', () => {
        expect(missingSources({ 'DUK-API': true, 'DPMUL-API': false, Redis: true })).toEqual(['usti_city']);
    });

    // MDT-API's vehicles are unknown, so its state says nothing a rider can use.
    it('ignores unknown sources and those it does not report', () => {
        expect(missingSources({ 'MDT-API': false, Redis: false })).toEqual([]);
    });
});
