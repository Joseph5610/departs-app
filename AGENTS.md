# departs-app: rules for agents

Real-time public transport PWA for Czech and Slovak cities (`shared/cities.ts`). Vite + React 19 + TypeScript + Tailwind v4 + shadcn/ui; backend on Cloudflare Pages Functions. Static GTFS-derived data (stops, routes, shapes, schedules) is built by the sibling repo `departs-data`; the app and `functions/` only read it. The rules below are mandatory; ESLint (`eslint.config.js`) enforces the ones marked so.

## 1. Architecture

### State

- **Server data lives in React Query** (`hooks/data/`); Zustand stores hold client state only. Never copy query data into a store.
- **Minimal state**: stores hold IDs, settings and raw inputs (a ride, push patches). Anything derivable is derived in hooks or selectors.
- **No React Context**: components read stores directly with granular selectors (`s => s.value`).
- **Transient UI state** (drawer height, an open dropdown) stays local `useState`, never in a store.
- **Persistence** goes through Zustand `persist`, never manual `localStorage` / `sessionStorage` or raw `JSON.parse`.

| Store              | File                  | Holds                                                                 |
| ------------------ | --------------------- | --------------------------------------------------------------------- |
| `SelectionStore`   | `selectionStore.ts`   | Following, line filter and highlighted trip (URL owns the IDs)        |
| `ViewportStore`    | `viewportStore.ts`    | Map bounds, line route filter, selected place, shown station plan and floors, last camera (persisted) |
| `PreferencesStore` | `preferencesStore.ts` | User settings, favorites, search history (persisted)                  |
| `GeolocationStore` | `geolocationStore.ts` | User location, focus requests, last coarse location (persisted)       |
| `MapMetadataStore` | `mapMetadataStore.ts` | Map loaded state, label layer ID, MapRef and camera actions           |
| `PWAStore`         | `pwaStore.ts`         | PWA installation and update status                                    |
| `UiStore`          | `uiStore.ts`          | Which app-level modals are open                                       |
| `RideStore`        | `rideStore.ts`        | My trips (boarding stop, exit, alert lead) and a followed ride (persisted) |
| `EnrichmentStore`  | `enrichmentStore.ts`  | WebSocket push patches by trip/vehicle ID, pruned after silence TTL   |

### Hooks (one-way: 1 → 2 → 3, ESLint)

1. **`data/`**: React Query hooks that talk to the API and own the cache (`useVehicles`, `useDepartures`).
2. **`derived/`**: combine data hooks, stores and `domain/` functions into single objects (`useSelectedVehicle`, `useStopSearch`).
3. **`features/`**: side effects, URL sync, camera, animations (`useMapInterface`).

Transforms are pure. Non-trivial ones are plain functions in `src/domain/`; hooks only wire stores and queries to them, wrapped in a module-level `memoizeLast`. A transform that may change nothing returns its input itself (`mapStable` from `@/lib/memoize`), since memoized consumers key on identity.

### Source layout

- **`src/domain/<area>/`**: pure transit logic (`departures`, `vehicles`, `rides`, `realtime`, `routes`, `stops`, `transfers`, `alerts`, `cities`, `home`, `pointsOfSale`, `indoor`, plus `time.ts`, `delay.ts`). Functions over immutable data: no classes, React, hooks, stores or components (ESLint). Outside an area, import its `index.ts` only (`@/domain/vehicles`).
- **Components and hooks hold no transit rules.** Anything that filters, sorts, groups, counts or classifies transit data is a `domain/` function; components keep rendering, `t()` texts and styling.
- **`shared/`**: facts and rules both the app and `functions/` apply, so screen and server agree (`site.ts`: hosts, contact and VAPID public key, the one file a fork edits; `cities.ts`: each city's location, zone, timezone and features; `rides.ts`: when a vehicle left a stop, boarding grace). Imports only its own files and `zod/mini` (ESLint); the app reads it as `@shared/…`, `functions/` by relative path.
- **`src/lib/`**: infrastructure only (API client, memoization, URLs, device cache, geometry, search helpers, map icons). No transit rules. There is no `utils/` folder.
- **`src/config/`**: tunables and tables (`ROUTE_TYPE_ORDER`, `DELAY_TIERS`, thresholds), never the functions that apply them. Backend values go to `functions/_core/config.ts` (cross-network) or `_feeds/<network>/config.ts`. Never a loose `const` for a tunable.
- **`functions/`**: `api/` endpoints → `_cities/` (`<city>.ts` config, `<city>Wiring.ts` its services) → `_domain/<network>/` services → `_feeds/<network>/` upstream clients → `_core/` shared infra (cache, time, decoding). Handlers go Validate → Fetch → Normalize → Cache.
- **Imports** (ESLint): `@/` across folders, `./` within one, never `../`. App types from `@/types`, `shared/` types from `@shared/…` (`@/types` does not re-export them).
- **File names**: components PascalCase, a file built around one class PascalCase after it, everything else camelCase. Kebab-case only for generated shadcn files in `components/ui/` and routes under `functions/api/`.

### Vehicle data priority

`useSelectedVehicle` merges sources in this order (`src/domain/vehicles/merge.ts`, covered by tests): 1. Detail API (`useVehicleDetail`), 2. live stream (`useVehicles`), 3. selection state (IDs). The position is always the stream's, like the rest of the map; if the detail has `is_static_fallback: true`, the stream's delay wins too. A trip another network lists too (`useVehicleTwin`) is then joined with that network's report by `joinTrips`, only where the two timetables agree; the open trip keeps its own stop sequences, which rides and shared links name.

## 2. Map performance

The map runs at 60 fps; React renders are too slow for high-frequency updates.

- High-frequency visuals (the selected vehicle pulse) bypass React: `requestAnimationFrame` plus `map.setPaintProperty()` / `map.setLayoutProperty()` only.
- Every `requestAnimationFrame` loop and map listener is cleaned up.
- Map layer components are `React.memo` with primitive props only.
- Live queries poll at the user's `refreshIntervalS` (preferences store); vehicle positions use `keepPreviousData`.

## 3. UI and domain rules

- **Components**: plain functions with typed props, never `React.FC`; React APIs as named imports, types through the `React` namespace. No IIFEs in JSX: a branchy fragment becomes a small component.
- **DetailPanel** manages the mobile drawer and the desktop sheet; keep its responsive switch intact.
- **Primitives**: views `Tabs` with a `TabsList`, a setting's or filter's options `Tabs` with an `OptionsList` (`components/ui/tabs`), filters a `FilterChip` (a `Toggle`), a panel's network a picker under its title (`TitleMenu`), a filter with many options a `DropdownMenu` on an icon, grouped rows `Item variant="row"`, titles `SectionTitle`, small-caps headings `SectionHeading`, read-only facts a row or `Badge variant="info"`, a tapped badge, row or card a `Pressable`, a styled control a `Button`, a text action beside a panel's close button a `PanelAction`, an empty state shadcn `Empty`.
- **Styling** (partly ESLint): `cn` from `@/lib/cn`; corners `rounded-full|surface|nested|badge|badge-fluid|sheet`; glass from `glassy*` (what floats over a panel, such as a menu or the toolbar, adds `glassy-raised`); text from the `type-*` styles in `index.css` (`type-row`, `type-note`, `type-headsign`…), never `text-*` sizes or pixels; design tokens (`bg-card`, `text-muted-foreground`), never hard-coded colours; a style several components share becomes a variant, never a copied class string. Layouts respect `env(safe-area-inset-*)`. No decorative emoji or icon filler, and no `·` between facts: a time goes to the row's end, a state to an icon, a label to `Badge variant="tag"`.
- **Vehicle types** are `AppRouteType` (`shared/api.ts`); `departs-data` translates GTFS codes, the app never uses them.
- **Metro departures** are grouped by line + direction.
- **Line colours** come from each city's `routes.json`, and for lines it does not list, with `colorsUnlistedLines` in `src/config/cities.ts`, from their mode's colour; map icons from `src/lib/map/icons.ts`.
- **Time zones**: times are shown and compared in the city's `timezone` (`shared/cities.ts`), never the device's or a hard-coded zone.
- **i18n**: every key goes into `cs`, `sk` and `en` (`src/i18n/locales/`).
- **Stops**: the app reads `stops.json` as a `StopModel` (`src/domain/stops/model.ts`), every id and alias resolving through `resolveStop`. A stop has one id (station or platform) in URLs, favourites and query keys; only `departuresRequestId` expands it for networks whose departures API knows no stations. The map gets a slim GeoJSON projection (`toMapStops`); nothing else uses GeoJSON stops.
- **Region and opened network**: `selectedCity` is the region the user is in; only the switcher, panning with nothing open, locating and a link from outside change it, never opening a stop or trip, nor Back. Only `switchRegion` changes it, moving the map itself; the URL follows it (`useRegionUrl`) and is read once, at launch. No effect moves the map because the region changed. The panel, the trip's line and its live position belong to `useOpenedCity()` (the URL's network), which is passed to data hooks whose `city` defaults to the selected region.
- **Stops networks share** come from `places/places.json` (`src/domain/stops/places.ts`), paired by id in `departs-data`; the app never pairs two networks' stops by name or distance. A wrong pair is fixed in `departs-data` (`scripts/places-overrides.json`).

## 4. Code rules

- API calls use `apiFetch` (`@/lib/apiClient`), never raw `fetch()`.
- `departs-data` files are read from the build `<dataset>/current.json` names (`shared/staticData.ts`): in `functions/` through `currentBuild`, whose `key` prefixes every cache of what was read; in the app through `buildFileQuery` (`@/lib/dataBuild`), which shows the copy at hand and replaces it once a newer build is published, or `useDataBuild` in the query key where the file names trips. Files joined by id are read in one `load`, never paired from separate caches. Never a hand-built URL, `?v=` or cache generation.
- Never `eslint-disable`; solve lint and type errors properly.
- No classes of static members only (ESLint); classes are for state or an interface implementation.
- Lookups over large collections (stops, vehicles, departures, routes) go through a `Map` or `Record` built once, never a `find` / `filter` / `some` / `includes` inside a loop.
- Fetch independent large datasets in parallel (`Promise.all`).
- Mappers return the app's typed shapes (`AppVehicleFeature`, `AppDeparture`).
- Zod costs CPU on every request, so it guards only what users send: request bodies, MCP requests and arguments, Turnstile tokens, and the app's own stored settings. Upstream feeds (Golemio, DÚK, KORDIS…) never go through zod: the envelope is checked by hand (`isFields`, `listOf`, `Array.isArray`) and items are read field by field (`functions/_core/utils/fields.ts`). Data we write ourselves (`departs-data` static files, edge cache, KV) is cast: its writer is the contract.
- Comments only where the next reader would otherwise make a wrong edit, in one line stating the constraint, not the evidence. JSDoc on exports is fine; no narration of changes or findings.
- Visual design does not change during refactors unless asked.

## 5. Testing

- **Unit** (Vitest, `npm run test:unit`): `*.test.ts` next to the code, node environment; builders (`departure()`, `vehicle()`, `patch()`, `NOW`) in `src/test/factories.ts`.
- **What gets tests**: logic that pairs, merges or derives transit data (push patches, vehicle merge, departure grouping, delay stats, route progress, time/DST, feed normalizers). Not trivial utils, components or map layers. Logic buried in a hook is extracted to `domain/` (or `functions/_core`, `_domain`) and tested there; no `renderHook` or jsdom.
- **Deterministic**: never the real clock (`NOW`, `vi.setSystemTime`). Mock only boundaries (`apiFetch`, time, storage); never `vi.mock` the project's own modules.
- **Readable**: names state the behaviour; explicit `toEqual` / `toMatchObject` over snapshots; at most a one-line comment naming the rule a test guards. Break the logic once to confirm a new test can fail.
- **E2E** (Playwright, `npm test`): specs in `tests/e2e/`, page objects in `tests/page-objects/`, against `wrangler pages dev dist` on 8788, API mocked with `page.route`. Specs import `test` from `tests/fixtures/test.ts` (local basemap, every network one small station without vehicles unless the spec mocks its own) and must pass with every outside service down; a spec that reads a live feed goes through `liveBody`. Every new user-facing flow gets a spec.
- **E2E in a cloud session**: the image's preinstalled Chromium is older than the build this Playwright pins, and has no matching ffmpeg, so run `PLAYWRIGHT_CHROMIUM_PATH=/opt/pw-browsers/chromium npm test -- --trace off`; never `npx playwright install`.
- **CI** (`.github/workflows/build.yml`) runs lint, `tsc -b`, unit and E2E tests on every push and PR to `master`.

## 6. Workflow

- **The user is the authority on endpoints and logic.** Never alter, "fix" or restructure existing API endpoints, URL paths or remote calls; an odd one (`;gtfsTripId=`) is correct. Refactors preserve behaviour: prove it with the existing tests or by comparing old and new on varied inputs.
- **Dev server** is `http://localhost:8788` (`npm run dev`), never `5173`.
- **Before concluding**, run `npm run build` (type-checks the app and `functions/`), `npm run lint` and `npm run test:unit`; all must pass.
- **Version**: bump `package.json` once per session or logical commit, and keep one matching block in `CHANGELOG.md`. Log only new features, important fixes and important architectural changes, one short sentence each; never refactors, lint fixes, renames, dev scripts or bugs made and fixed in the same session.
- **Scratch files** go to `/scratch` (git-ignored).
- **Replies** stay under 6 sentences and lead with the result. No step-by-step recap, restating the question, tables or headings unless asked, lists of what was not done, previews or long apologies. State caveats in one clause, show command output rather than prose, and offer detail instead of dumping it.
