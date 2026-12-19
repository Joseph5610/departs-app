import { describe, expect, it } from 'vitest';
import { isUnder, matchRoute, type RoutePattern } from './routeMatch';

const routes: RoutePattern<string>[] = [
    { path: '/api/cities', handler: 'cities' },
    { path: '/api/feedback', method: 'POST', handler: 'feedback' },
    { path: '/api/admin/feedback', method: 'GET', handler: 'adminFeedback' },
    { path: '/api/admin/:city/debug-feed', handler: 'debugFeed' },
    { path: '/api/:city/vehicles', handler: 'vehicles' },
];

describe('matchRoute', () => {
    it('matches literal paths and keeps parameters as written, one trailing slash allowed', () => {
        expect(matchRoute(routes, 'GET', '/api/cities')).toEqual({ handler: 'cities', params: {} });
        expect(matchRoute(routes, 'GET', '/api/prague/vehicles/')).toEqual({ handler: 'vehicles', params: { city: 'prague' } });
        expect(matchRoute(routes, 'GET', '/api/pr%61gue/vehicles')).toEqual({ handler: 'vehicles', params: { city: 'pr%61gue' } });
        expect(matchRoute(routes, 'GET', '/api/%E0/vehicles')).toEqual({ handler: 'vehicles', params: { city: '%E0' } });
    });

    it('answers only the route method', () => {
        expect(matchRoute(routes, 'GET', '/api/feedback')).toBeNull();
        expect(matchRoute(routes, 'POST', '/api/feedback')?.handler).toBe('feedback');
        expect(matchRoute(routes, 'POST', '/api/admin/feedback')).toBeNull();
    });

    // Access guards `/api/adm*` by the raw path: no other spelling may reach an admin handler.
    it('never resolves an admin route from an escaped, re-cased or doubled path', () => {
        for (const path of ['/API/admin/feedback', '/api/ADMIN/feedback', '/api/%61dmin/feedback', '//api/admin/feedback', '/api//admin/feedback', '/api/admin/feedback//']) {
            expect(matchRoute(routes, 'GET', path)?.handler).not.toBe('adminFeedback');
        }
        expect(matchRoute(routes, 'GET', '/api/%61dmin/prague/debug-feed')).toBeNull();
    });

    it('rejects empty parameters and extra segments', () => {
        expect(matchRoute(routes, 'GET', '/api//vehicles')).toBeNull();
        expect(matchRoute(routes, 'GET', '/api/prague/vehicles/x')).toBeNull();
    });
});

describe('isUnder', () => {
    it('covers the mount point and paths below it only', () => {
        expect([isUnder('/api', '/api'), isUnder('/api', '/api/x'), isUnder('/api', '/apix'), isUnder('/api', '/')]).toEqual([true, true, false, false]);
    });
});
