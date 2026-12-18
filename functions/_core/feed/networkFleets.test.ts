import { describe, expect, it } from 'vitest';
import { accessCookie, networkFleetsBody, parseRegions } from './networkFleets';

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
    const parse = (query: string) => parseRegions(new URLSearchParams(query), known);

    it('takes known slugs in ascending order', () => {
        expect(parse('regions=brno,idzk')).toEqual(['brno', 'idzk']);
    });

    it('refuses an unsorted, repeated, unknown or missing list, so each set has one cached URL', () => {
        for (const query of ['regions=idzk,brno', 'regions=brno,brno', 'regions=brno,xx', '']) expect(typeof parse(query)).toBe('string');
    });
});

describe('accessCookie', () => {
    const cookies = 'theme=dark; CF_Authorization=jwt; other=1';

    it('passes only the Access sign-in, and only on a preview', () => {
        expect(accessCookie('branch.departs-app.pages.dev', cookies)).toBe('CF_Authorization=jwt');
        expect(accessCookie('departs.app', cookies)).toBeNull();
        expect(accessCookie('branch.departs-app.pages.dev', 'theme=dark')).toBeNull();
    });
});
