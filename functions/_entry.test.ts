/// <reference types="vite/client" />
import { describe, expect, it } from 'vitest';
import { ROUTES } from './_entry';

const [routesJson] = Object.values(import.meta.glob<{ include: string[] }>('../public/_routes.json', { eager: true, import: 'default' }));

const covers = (rule: string, path: string) => (rule.endsWith('/*') ? path.startsWith(rule.slice(0, -1)) : rule === path);

/** Pages' file routes: each `.ts` under `api/` but tests and `_middleware`, plus the root route files, as `/a/:b/c`. */
const fileRoutes = [...Object.keys(import.meta.glob(['./api/**/*.ts', '!./api/**/*.test.ts', '!./api/**/_middleware.ts'])), './mcp.ts', './sitemap.xml.ts']
    .map(f => f.replace(/^\./, '').replace(/\.ts$/, '').replace(/\[([a-z]+)\]/g, ':$1'))
    .sort();

describe('worker entry', () => {
    it('routes every file route under functions/', () => {
        expect(ROUTES.map(r => r.path).sort()).toEqual(fileRoutes);
    });

    it('serves every route through _routes.json', () => {
        const uncovered = ROUTES.map(r => r.path.replace(/:[a-z]+/g, 'x')).filter(path => !routesJson.include.some(rule => covers(rule, path)));
        expect(uncovered).toEqual([]);
    });
});
