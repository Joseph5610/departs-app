/** A route of the API: a path pattern whose `:name` segments are parameters, and the method it answers (any when absent). */
export interface RoutePattern<H> {
    path: string;
    method?: 'GET' | 'POST';
    handler: H;
}

export interface RouteMatch<H> {
    handler: H;
    params: Record<string, string>;
}

/**
 * The route a request names, as Pages Functions resolved it: segments compared as written (no decoding,
 * case-sensitive) and one trailing slash allowed. Access guards `/api/adm*` by the raw path, so no
 * other spelling may reach an admin handler.
 */
export function matchRoute<H>(routes: readonly RoutePattern<H>[], method: string, pathname: string): RouteMatch<H> | null {
    const path = pathname.length > 1 && pathname.endsWith('/') ? pathname.slice(0, -1) : pathname;
    const segments = path.split('/');
    for (const route of routes) {
        if (route.method && route.method !== method) continue;
        const params = matchSegments(route.path.split('/'), segments);
        if (params) return { handler: route.handler, params };
    }
    return null;
}

function matchSegments(pattern: string[], segments: string[]): Record<string, string> | null {
    if (pattern.length !== segments.length) return null;
    const params: Record<string, string> = {};
    for (let i = 0; i < pattern.length; i++) {
        const part = pattern[i];
        const segment = segments[i];
        if (part.startsWith(':')) {
            if (!segment) return null;
            params[part.slice(1)] = segment;
        } else if (part !== segment) {
            return null;
        }
    }
    return params;
}

/** Whether the path lies under a mount point (`/api` covers `/api` and `/api/…`), as Pages mounts a folder's `_middleware`. */
export function isUnder(mount: string, pathname: string): boolean {
    return pathname === mount || pathname.startsWith(`${mount}/`);
}
