import { describe, expect, it } from 'vitest';
import { accessCookie, fleetPath, networkFleetsBody, parseFleetQuery } from './networkFleets';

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

describe('parseFleetQuery', () => {
    const isBounds = (b: string) => b.split(',').length === 4;
    const parse = (query: string) => parseFleetQuery(new URLSearchParams(query), known, isBounds);

    it('takes known slugs in ascending order, a whole network among them and bounds', () => {
        expect(parse('regions=brno,idzk&whole=brno&bounds=1,2,3,4')).toEqual({ regions: ['brno', 'idzk'], whole: 'brno', bounds: '1,2,3,4' });
        expect(parse('regions=brno')).toEqual({ regions: ['brno'], whole: null, bounds: null });
    });

    it('refuses an unsorted, repeated, unknown or missing list, so each set has one cached URL', () => {
        for (const query of ['regions=idzk,brno', 'regions=brno,brno', 'regions=brno,xx', '']) expect(typeof parse(query)).toBe('string');
    });

    it('refuses a whole network it does not read, or malformed bounds', () => {
        expect(typeof parse('regions=brno,idzk&whole=prague')).toBe('string');
        expect(typeof parse('regions=brno,idzk&whole=brno&bounds=1,2')).toBe('string');
    });
});

describe('fleetPath', () => {
    const bounds = '48.9,15.4,49.6,17.6';

    it('reads the whole network in full and only the view of the others', () => {
        expect(fleetPath('brno', 'brno', bounds)).toBe('/api/brno/vehicles');
        expect(fleetPath('prague', 'brno', bounds)).toBe(`/api/prague/vehicles?bounds=${bounds}`);
    });

    it('reads every network in full without a view', () => {
        expect(fleetPath('prague', 'brno', null)).toBe('/api/prague/vehicles');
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
