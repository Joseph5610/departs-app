# Edge settings

Optional but recommended once the app runs on your own domain ([Production deployment](./deployment.md), step 5). These are **zone-level** settings: they apply to traffic through your zone's hostnames (`<domain>`, and `data.<domain>` if it serves the data). Edge caching keeps Function CPU, the free plan's tightest limit, low as traffic grows.

## Cache Rules

Caching > Cache Rules. Functions set their own `Cache-Control` per endpoint; these rules make that JSON cacheable at the edge, so most client polls are answered without running a Function. Create them in this order:

| # | Name | Match | Settings |
| - | ---- | ----- | -------- |
| 1 | api cache | URI Path starts with `/api` | Eligible for cache; Edge TTL: **Use cache-control header if present** (respect origin). Leave Browser TTL alone. |
| 2 | data cache (only for self-hosted data on your zone) | Hostname equals `data.<domain>` | Eligible for cache; Edge TTL **override, 3 days**, with status code `404` **no store**; Browser TTL **override, 3 days**; cache key keeps the query string. |
| 3 | sitemap | URI Path wildcard `/sitemap.xml` | Eligible for cache; Edge TTL and Browser TTL **respect origin**; Serve stale content while revalidating **on**. |

- Rule 1 must respect origin: TTLs differ per endpoint (10 s for live feeds, longer for static data), and uncacheable answers use `max-age=0` or `no-store`. `/api/admin/*` sends `private, no-store`, so it is never cached despite matching.
- Rule 2 can keep data long because every build is published under its own path (`<city>/<build>/…`) and never changes there; the app finds the current build in `<city>/current.json`, which it asks for under a URL that changes every minute, so a rebuild reaches users within a minute; a cache key without the query string would hold one `current.json` for days. A `404` must not be stored: it is how a reader learns that its build was replaced.
- Turn on **Tiered Cache** with Smart Topology (Caching > Tiered Cache), so cache misses across data centers collapse into one upstream fetch.

**Check:** run `curl -sI https://<domain>/api/cities` twice; the second response has `cf-cache-status: HIT`.

## Rate limiting

Security > Security rules. The free plan allows one rule.

| Name | Match | Counting | Limit | Action |
| ---- | ----- | -------- | ----- | ------ |
| api rate limit | URI Path wildcard `/api/*` **or** URI Path wildcard `/mcp` | per IP, per data center (`ip.src`, `cf.colo.id`) | 40 requests / 10 s | Block for 10 s |

It catches scrapers and runaway clients; the app's own polling stays well below it.

`/api/vehicles?regions=…` reads each network through its own `/api/{city}/vehicles` as a subrequest. Those subrequests come from Cloudflare's addresses, shared by every user of a data center, so leave them out of the rule: add `and not any(http.request.headers["cf-worker"][*] eq "<domain>")` to its match. Cloudflare sets `CF-Worker` itself, so a client cannot forge it. **Check:** with the map open, the Function logs show no blocked `/api/<city>/vehicles` subrequest.

## Redirects

Account level: Bulk Redirects.

- `www.<domain>` → `https://<domain>`. `www` needs a proxied placeholder DNS record (e.g. `A 192.0.2.1`) so the redirect can fire.
- `<project>.pages.dev` → `https://<domain>`, so all traffic goes through the zone rules above.

Use 301 and enable *preserve query string*, *subpath matching* and *preserve path suffix*, so deep links keep their path.

## Other settings (as we run them)

- **SSL/TLS**: Full; Always Use HTTPS on; HTTP/3 and 0-RTT on.
- **Bots**: Bot Fight Mode on, with Cloudflare-managed `robots.txt`.
- **Web Analytics**: enable it in one place, either for the zone (automatic injection) or in the Pages project; both together count each page view twice.
- **Speed** (Speed > Optimization): Rocket Loader, Early Hints and Brotli on; Polish and Mirage off. Rocket Loader rewrites the page's `<script>` tags to defer them, so if the app or PWA boot misbehaves on `<domain>` but not on `pages.dev`, turn it off first.
