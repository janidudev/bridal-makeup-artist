# Navigation performance matrix

Audit date: 13 December 2026 · Audit only. Companion to [SIDEBAR_NAVIGATION_AUDIT.md](SIDEBAR_NAVIGATION_AUDIT.md).

Sources: [evidence/admin-desktop-1000rows.json](evidence/admin-desktop-1000rows.json) and [evidence/admin-mobile-1000rows.json](evidence/admin-mobile-1000rows.json) (production build, loopback PostgreSQL, 1,000 historical bookings; mobile = 390 px, 80 ms latency, 4× CPU), query definitions read from `src/features/admin/*-query.ts`. "n/m" = not measured. Nothing here is newly measured; no figure is estimated.

## 1. Per-route data and prefetch map

All keys are `["admin", ownerId, ...]`, so cache entries are owner-scoped. Prefetch = what `AdminPrefetchLink.warm()` starts on hover (65 ms), focus or pointer-down (`prefetch.tsx:146-203`).

| Sidebar item | Page segment | Screen component | Query key suffix | Endpoint | staleTime / gcTime | Data prefetched on intent | Extra warm | Payload (loopback) | API p50 / p95 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Overview `/admin` | `admin/page.tsx` | `DashboardScreen` → `Overview` | `dashboard` | `GET /api/admin/schedule/dashboard` | 30 s / 15 min | yes | none | 8,743 B | 11.7 / 16.3 ms |
| Enquiries `/admin/enquiries` | `[...path]` | `AppointmentList` | `enquiries, list, {params}` | `POST /api/admin/appointments/enquiries` | 30 s / 15 min, `keepPreviousData` | yes, default params | none | 7,939 B (shared shape with bookings list) | 12.7 / 13.3 ms |
| Bookings `/admin/bookings` | `[...path]` | `AppointmentList` | `bookings, list, {params}` | `POST /api/admin/appointments/bookings` | 30 s / 15 min | yes, default params | none | 7,939 B | 12.7 / 13.3 ms |
| Calendar `/admin/calendar` | `admin/calendar/page.tsx` | `CalendarScreen` → dynamic `CalendarSurface` | `calendar, YYYY-MM` | `GET /api/admin/schedule/calendar?month=` | 25 s / 15 min, `keepPreviousData` | yes, month from shell timezone | `import("./calendar")` chunk preload; next month at 900 ms idle (hover devices) | 10,269 B | 10.9 / 24.4 ms |
| Customers `/admin/customers` | `[...path]` | `Customers` | `customers, list, {params}` | `POST /api/admin/directory/customers` | 60 s / 15 min | yes, `directoryDefaults` | none | 211 B (fixture) | 9.1 / 10.1 ms |
| Services `/admin/services` | `[...path]` | `Services` | `services, list, {params}` | `POST /api/admin/directory/services` | 5 min / 30 min | yes | none | n/m | n/m |
| Availability `/admin/availability` | `[...path]` | `ProductionConfiguration` | `settings, availability` | `GET /api/admin/configuration/availability` | 5 min / 30 min | yes | none | n/m (benchmark "availability" = public day-slot endpoint 1,200 B, not this one) | n/m |
| Website `/admin/website` | `[...path]` | `ProductionConfiguration` | `website, website` | `GET /api/admin/configuration/website` | 5 min / 30 min | yes | none | n/m | n/m |
| Settings `/admin/settings` | `[...path]` | `ProductionConfiguration` | `settings, settings` | `GET /api/admin/configuration/settings` | 5 min / 30 min | yes | none | n/m | n/m |
| (bell) Notifications | `[...path]` | `ProductionNotifications` | `notifications, {page, unread}` | `GET /api/admin/notifications?page=&unread=` | 20 s | yes | summary polled every 30 s by layout | 32 B (summary) | 24.4 / 81.8 ms |
| Shell (always mounted) | layout | `Shell` | `shell`, `notification-summary` | `/api/admin/shell`, `?summary=1` | 30 s, 20 s | SSR-hydrated | none | 179 B / 32 B | 31.0 / 37.6 ms, 24.4 / 81.8 ms |

Coordination check: for every row the prefetched key is identical to the key the screen subscribes to on first render, so a warmed entry is a cache hit (code comparison: `prefetch.tsx` vs `dashboard-screen.tsx:14`, `calendar-screen.tsx:46-53`, `appointment-list.tsx:101-114`, `directories.tsx:70-78`, `production-configuration.tsx:14`). Hit rate in real use: n/m.

## 2. Measured click-to-content (existing harness)

Click → destination content rendered and visible. This single number spans phases 2 to 6 of the requested breakdown; the harness cannot separate them. "first" = first visit, JavaScript not yet loaded; "repeat" = revisit. Warm trigger in the harness is Playwright's pointer move + press, i.e. hover and pointer-down arrive together, so this is **not** a clean "hover first" vs "click without hover" comparison.

| Route | Desktop first | Desktop repeat p50 / p95 | Mobile first | Mobile repeat p50 / p95 | First-visit extra JS (desktop / mobile) | Requests on repeat p50 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Overview | 80 ms | 79.6 / 124.5 | 601 ms | 352.4 / 363 | 0 | 0 |
| Enquiries | 271 | 61.0 / 138.4 | 1,561 | 218.6 / 244 | 180,796 / 189,095 B | 0 |
| Bookings | 83 | 68.3 / 90.5 | 318 | 266.9 / 273 | 0 | 0 |
| Calendar | 394 | 84.0 / 96.1 | 1,251 | 271.5 / 286 | 73,945 B | 0 |
| Customers | 90 | 57.6 / 60.9 | 344 | 179.8 / 183 | 0 | 0 |
| Services | 82 | 54.2 / 55.2 | 327 | 143.0 / 167 | 0 | 0 |
| Availability | 81 | 61.0 / 80.3 | 385 | 190.5 / 195 | 0 | 0 |
| Website | 57 | 52.8 / 53.6 | 229 | 102.7 / 136 | 0 | 0 |
| Settings | 60 | 52.1 / 52.7 | 223 | 123.3 / 133 | 0 | 0 |
| Notifications | 58 | 52.0 / 91.7 | 199 | 83.7 / 103 | 0 | 0 |

Browser-paint-based repeat time (click → painted frame), p50: desktop 45.5 to 47.7 ms on every route; mobile Overview 307.7, Calendar 237.2, Bookings 217.5, Enquiries 178.3, Availability 153.4, Customers 127.3, Services 101.2, Settings 87.3, Website 79.5, Notifications 45.0 ms.

What the table shows:

1. **Desktop with a warm route is already fast** (52 to 84 ms p50) and uses no network.
2. **The 0 in the last column proves the prefetch + query cache work**, so mobile "repeat" time is pure client render under 4× CPU: Overview, Calendar and Bookings cost 267 to 352 ms of main-thread work (finding N4).
3. **First-visit cost is concentrated in two routes.** Enquiries carries the shared catch-all chunk; Calendar carries its own. The six other `[...path]` routes show 0 extra bytes because the chunk is already loaded (finding N3).
4. Mobile document load: TTFB 899 ms, DCL 2,222 ms, content visible 4,035 ms, script 340 ms. Not a sidebar click; shown for scale.

## 3. The six requested phases

| # | Phase | Existing data | Status |
| --- | --- | --- | --- |
| 1 | Pointer/click to immediate visual feedback | None. No pending UI exists, so feedback = commit time. | **Not measured**; N1 |
| 2 | Click to navigation initiation | Handlers are synchronous (code). Next starts the transition on click. | **Not measured** |
| 3 | Navigation initiation to route change | Spans RSC request + commit. Loopback p50 0 requests on repeat (cache hit). WAN: none. | **Not measured** over a real network |
| 4 | Route change to first visible content | Included in click-to-content above. Skeleton `Loading` appears when the query is pending. | **Not separated** |
| 5 | Route change to essential data ready | `requests` = 0 on repeat; first-visit data time not isolated. | **Not separated** |
| 6 | Data ready to fully interactive | Mobile repeat 84 to 352 ms of render is the nearest proxy. | **Not measured**; N4 |

## 4. Required test matrix: coverage

| Scenario | Covered by existing evidence? |
| --- | --- |
| First visit | Yes (Measured, "first"), loopback only |
| Repeat visit | Yes (Measured, "repeat") |
| Cold cache | Partly: first visit after sign-in, one run per route |
| Warm cache | Yes (repeat) |
| Hover before clicking | **No.** Hover and press are simultaneous in the harness. |
| Click without hovering | **No** (no baseline with prefetch withheld). |
| Desktop | Yes (5 samples) |
| Mobile emulation | Yes (3 samples), 80 ms latency |
| Real network latency (≥ 150 ms RTT) | **No** |
| Physical mobile device | **No device available** |
| Chrome Performance trace | **No** (`BRIDAL_BENCH_CHROME_TRACE` hook exists, not run) |
| React Profiler | **No** for this audit (`NEXT_PUBLIC_STUDIO_RENDER_PROFILE` build exists, not run) |

## 5. Attribution summary

| Delay | Phase it belongs to | Source | Evidence | Priority |
| --- | --- | --- | --- | --- |
| Nothing changes on screen after a click that was not prefetched | Click feel | `shell.tsx:83,90,156,159`; no `loading.tsx`; no `useLinkStatus` | Code + docs | P0 (N1) |
| Tap on a phone starts every request cold | Click feel + destination | `prefetch.tsx:211-217,230-233` | Code; mobile first 223 to 1,561 ms | P1 (N2) |
| First catch-all screen downloads about 200 KB extra JS | Destination | `[...path]/page.tsx:4-12`, `workspace.tsx:7-15` | Manifest 742,702 vs 542,086 raw B; first-visit JS 181 to 189 KB | P1 (N3) |
| 100 to 350 ms client render on phone with no network | Destination | `overview.tsx`, `calendar*.tsx`, `appointment-list.tsx`, `data-table.tsx` (suspected) | Mobile repeat times | P1 (N4) |
| Prefetch cost and hit rate unknown | Both | `prefetch.tsx:120-205` | None | P2 (N5) |
| Possible environment kill-switch | Both | `prefetch.tsx:37` | Not checked in Vercel | P2 (N6) |
| Shell re-render every 15 s | Click feel (minor) | `shell.tsx:107`, `sidebar.tsx:41-48` | Code | P3 (N7) |
| Three configuration screens, three fetches | Destination | `configuration-query.ts:36-47` | Code | P3 (N8) |
