import { describe, expect, it } from 'vitest';
import { networkFleetsBody, parseRegions } from './networkFleets';

const known = (slug: string) => ['brno', 'idzk', 'prague'].includes(slug);
const brno = '{"type":"FeatureCollection","features":[{"id":1}],"status":"ok"}';
const idzk = '{"type":"FeatureCollection","features":[],"status":"upstream_offline"}';

describe('networkFleetsBody', () => {
    it('keys each network\'s own answer by its slug', () => {
        const { body, offline } = networkFleetsBody([{ slug: 'brno', body: { body: brno, offline: false } }]);
        expect(JSON.parse(body)).toEqual({ networks: { brno: JSON.parse(brno) } });
        expect(offline).toBe(false);
    });

    it('is offline while any network is, keeping the others', () => {
        const { body, offline } = networkFleetsBody([
            { slug: 'brno', body: { body: brno, offline: false } },
            { slug: 'idzk', body: { body: idzk, offline: true } },
        ]);
        expect(JSON.parse(body).networks.brno).toEqual(JSON.parse(brno));
        expect(offline).toBe(true);
    });

    it('lists a network it could not read as failed', () => {
        const { body, offline } = networkFleetsBody([
            { slug: 'brno', body: { body: brno, offline: false } },
            { slug: 'idzk', body: null },
        ]);
        expect(JSON.parse(body)).toEqual({ networks: { brno: JSON.parse(brno) }, failed: ['idzk'] });
        expect(offline).toBe(true);
    });
});

describe('parseRegions', () => {
    it('takes known slugs in ascending order', () => {
        expect(parseRegions('brno,idzk', known)).toEqual(['brno', 'idzk']);
    });

    it('refuses an unsorted, repeated, unknown or missing list, so each set has one cached URL', () => {
        expect(parseRegions('idzk,brno', known)).toBeNull();
        expect(parseRegions('brno,brno', known)).toBeNull();
        expect(parseRegions('brno,xx', known)).toBeNull();
        expect(parseRegions(null, known)).toBeNull();
    });
});
