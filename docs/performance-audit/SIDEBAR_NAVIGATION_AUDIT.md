# Sidebar navigation audit

Audit date: 13 December 2026 · **Audit only. No application source was changed.**
Related: [NAVIGATION_PERFORMANCE_MATRIX.md](NAVIGATION_PERFORMANCE_MATRIX.md) · [NAVIGATION_OPTIMIZATION_PLAN.md](NAVIGATION_OPTIMIZATION_PLAN.md) · prior work: [BASELINE_AUDIT.md](BASELINE_AUDIT.md), [IMPLEMENTATION_REPORT.md](IMPLEMENTATION_REPORT.md), [CHECKLIST_STATUS.md](CHECKLIST_STATUS.md)

## 0. How to read this report

Every claim carries one of three labels.

| Label | Meaning |
| --- | --- |
| **Measured** | Taken from the existing benchmark output in [evidence/](evidence/) (production build, `scripts/benchmark-navigation.mjs`, disposable loopback PostgreSQL, 1,000 historical bookings). Desktop = Chromium 1440×900; mobile = 390 px, 80 ms added latency, 4× CPU. |
| **Code** | Read directly from the source at the cited `file:line`, or from the Next.js 16.5.1 docs shipped in `node_modules/next/dist/docs`. |
| **Not measured** | No number exists. Stated as such. |

**No new measurement was run for this audit.** The existing numbers come from a loopback server, so they contain almost no network round trip. The owner is in Sri Lanka and the deployment is in `iad1`, so they cannot show how long a real click waits on the network. Section 6 lists exactly what is not measured, and the plan's Phase 0 closes that gap before any change is made.

## 1. Verdict

The sidebar itself is not slow. It is a plain `next/link` with synchronous handlers, and it already has intent-based route and data prefetching that makes repeat desktop clicks cost 0 network requests. Two things make the app *feel* slow, and they are different problems.

| Question | Answer in one line |
| --- | --- |
| **Why does the click feel delayed?** | Nothing on screen changes until the server answers. The active item is derived from `usePathname()`, which only updates when the navigation commits, and there is no `loading.tsx` or link-pending state, so the old page sits unchanged for one network round trip whenever the route was not already prefetched (touch devices, first click, keyboard-less quick clicks). |
| **Why does the destination take longer to show content?** | Two separate costs. (a) On a first visit the catch-all admin page ships every admin screen, about 200 KB more JavaScript than Overview, so the first of Enquiries/Bookings/Customers/Services/Settings/etc. pays a download (Measured: Enquiries 1,561 ms vs Bookings 318 ms on mobile). (b) After navigation every screen renders on the client from a client-side query, so on a phone the render alone costs 100 to 350 ms even with zero network requests (Measured). |

## 2. Phase 1: sidebar interaction

| Check | Finding | Evidence |
| --- | --- | --- |
| Click handler | `onClick={close}` only calls `setOpen(false)`. Synchronous, no `preventDefault`, no await. Does not block navigation. | Code: `src/features/admin/shell.tsx:121,158`; `src/components/ui/sidebar.tsx:41-48` |
| Waits on async work? | No. Navigation is the default `next/link` transition. | Code: `src/features/admin/prefetch.tsx:207-234` passes `onClick` straight through |
| Event handlers that block navigation | None. Handlers are `onPointerEnter/Leave/Down`, `onFocus/Blur`; none calls `preventDefault`. | Code: `prefetch.tsx:211-233` |
| `Link` used correctly | Yes. Real `href`, `aria-current`, wrapper renders `next/link`. `prefetch={false}` for `/admin*` is deliberate (viewport prefetch replaced by manual intent prefetch). | Code: `prefetch.tsx:207-210` |
| **Active state updates immediately** | **No.** `page` comes from `usePathname()` (`shell.tsx:83,90`) and drives `current` and `aria-current` (`shell.tsx:156,159`). `usePathname()` changes only after the navigation commits. No `useLinkStatus`, `useTransition`, `useOptimistic` or `startTransition` exists anywhere under `src/`. | Code (grep) |
| **Immediate visual feedback** | **None.** There is no pending indicator on the clicked link, and no `loading.tsx` in the whole app (`find src/app -name loading.tsx` returns nothing). Next's docs state that a dynamic route without `loading.tsx` makes the client wait for the server and "can give the users the impression that the app is not responding". | Code + docs: `linking-and-navigating.md` "Dynamic routes without loading.tsx"; CHECKLIST_STATUS rows 90 and 204 already record this as FAIL |
| Unnecessary re-renders | `Shell` re-renders every 15 s in production because `useNow()` runs unconditionally (`shell.tsx:107`; `lib/use-now.ts`) although `now` is only read in the demo branch (`shell.tsx:108-111`). The `SidebarProvider` context value is a new object on every provider render (`sidebar.tsx:41-48`), so every `useSidebar()` consumer re-renders with it. `Shell` also contains `GlobalSearch` and two `Account` menus. Size of the cost: **not profiled**. | Code |
| Expensive components blocking the main thread | None in the sidebar. The benchmark recorded **0 long tasks** at every sample point on desktop and mobile. | Measured (`documentLoad.longTasks`) |
| Layout remounting on route change | No. `AdminShell` is in `admin/layout.tsx`, which Next does not re-render for sibling navigation. Heap and DOM stay flat over repeated navigation (22.3 to 20.2 MB, 5,744 to 2,895 nodes). | Code + Measured |
| Component remounting between screens | `AppointmentList` is keyed by `kind + params`, so Enquiries↔Bookings remounts cleanly and cannot show the other list's rows. | Code: `appointment-list.tsx:50-54` |
| Mobile vs desktop sidebar | Same markup and handlers. Mobile differs by CSS drawer (`mobile-scrim`, `.open`) and by the input device: touch has no hover, so the 65 ms hover prefetch never runs. `onClick={close}` closes the drawer synchronously. | Code |

**Phase 1 conclusion.** Event handling is correct. The defect is the absence of any feedback that does not depend on the server (finding N1).

## 3. Phase 2: route prefetching

How it works today (`src/features/admin/prefetch.tsx`):

| Trigger | Route prefetch | Data prefetch |
| --- | --- | --- |
| Mouse `pointerenter` | After 65 ms: `router.prefetch(href, {kind:"full"})` (line 137) | Same tick: `schedulePrefetch(...)` priority 1 (lines 146-203) |
| Keyboard `focus` | Immediately | Immediately |
| `pointerdown` (mouse, touch, pen) | Immediately | Immediately |
| Viewport entry | **Disabled** (`prefetch={false}`) | none |
| Touch hover | n/a | n/a |

| Question | Finding |
| --- | --- |
| Static vs dynamic routes | Every admin route is dynamic: root layout awaits `connection()` (`app/layout.tsx:18`). Without `loading.tsx` Next skips automatic prefetch of dynamic routes, so the manual `kind:"full"` call is the only route prefetch. Per the docs, `router.prefetch` results are cached for the `staleTimes.static` default of 5 minutes. (Code + docs) |
| Hover / focus / pointer intent | Present for mouse, keyboard and pointer-down. **Absent as an early signal for touch**: the first event on a phone is `pointerdown`, roughly one tap before `click`. (Code) |
| Duplicated requests | Route prefetch is de-duplicated per `href` for 30 s per `QueryClient` (`prefetch.tsx:131-143`), so the bell and calendar icons that share an href with a sidebar item do not double-fetch. Data prefetch is de-duplicated by key in `PrefetchScheduler` (`lib/prefetch-scheduler.ts:15-24`), concurrency 2, queue capped at 12. Benchmark: p50 requests per repeat navigation = 0. (Code + Measured) After the 30 s window a repeated hover calls `router.prefetch` again; whether Next treats that as a cache hit is **not measured**. |
| Prefetch effective in production | Measured effect: repeat navigations issue 0 requests (p50) on all 10 routes, desktop and mobile. Hit rate and bytes wasted in real use: **not measured** (`recordSpeculation` exists only in profiling builds). |
| `NEXT_PUBLIC_DISABLE_PREDICTIVE_PREFETCH` | Honoured in `prefetch.tsx:37`. It is not set in any file under `src/`, `scripts/` or `playwright.config.ts`; the Vercel environment was **not checked**. If it were set to `1` in production all intent prefetching would be silently off. Verify before anything else (plan Phase 0). |
| `loading.tsx` | None anywhere (finding N1). |
| `Suspense` placement | `Suspense` wraps client screens inside `[...path]/page.tsx` and `calendar/page.tsx`. Those screens do not suspend on the server, so these boundaries never show on navigation; the client-side `Loading` skeleton shown while a query is pending is a plain conditional (`appointment-list.tsx:155`, `directories.tsx:120`, `production-configuration.tsx:15`). A Suspense inside the page is not a navigation boundary: the router still waits for the RSC response before committing. (Code + docs) |

## 4. Phase 3: data fetching

Per-route detail (query keys, `staleTime`, endpoints, payloads, timings) is in [NAVIGATION_PERFORMANCE_MATRIX.md](NAVIGATION_PERFORMANCE_MATRIX.md). Summary of what the inspection established:

- **Route and data prefetch are coordinated for the one case that matters.** `warm()` fires `router.prefetch` and the matching `prefetchQuery` in the same tick, so the RSC request and the API request run in parallel rather than as a waterfall. The prefetched query keys equal the keys the screens read, so the cache is actually hit. Checked: `dashboardQuery`, `calendarQuery`, `appointmentListQuery(initialAppointmentParams)`, `directoryQuery(directoryDefaults)`, `configurationQuery`, `notificationListQuery`.
- **No request waterfall on the data path.** One bounded endpoint per screen; there is no screen that waits on one query to start another. The full-workspace read (608,421 bytes) is not used on any admin route (Measured: 0 reads).
- **Freshness is sensible.** 20 to 30 s for live schedule data, 60 s customers, 5 min services and configuration. Invalidation is driven by a 30 s notification-summary poll that marks only affected topics stale (`server-state.tsx:76-138`), plus an in-tab broadcast (`query-provider.tsx:78-136`). No over-invalidation found.
- **Database and server are not the bottleneck on loopback.** API p50 9 to 40 ms; session lookup under 0.1 ms; index-only scans. Real deployed latency is **not measured**.
- **Cold path still has a serial chain.** RSC and API run in parallel, but the destination's JavaScript chunk cannot start until the RSC response names it, and the screen cannot render until both arrive (finding N3).

## 5. Findings, by priority

Priority scale: P0 = directly causes the reported symptom with strong evidence; P1 = large, evidenced contribution; P2 = real but smaller or unproven; P3 = polish.

### N1 · P0 · Code + docs · No navigation feedback until the server responds (why the click feels delayed)

- **Where:** `src/features/admin/shell.tsx:83,90,156,159` (active state from `usePathname()`); no `loading.tsx` under `src/app`; `src/features/admin/prefetch.tsx:207-234` (no `useLinkStatus`).
- **Mechanism:** click starts a React transition. The old page stays on screen, fully interactive-looking, until the RSC payload arrives and commits. The sidebar highlight moves only then. When the route was prefetched (desktop hover, ≥ 65 ms dwell) that is a cache hit and feels instant. When it was not (touch devices; a fast click; a link not hovered such as the bell or calendar icon on touch; first sign-in), the wait is one full network round trip plus function start, with zero visual response.
- **Magnitude:** **Not measured.** Loopback shows 60 to 90 ms; a real round trip from Sri Lanka to `iad1` is far larger (earlier probes in BASELINE_AUDIT F4: 646 ms total from Negombo). That figure is for a full request, not for this RSC call.
- **Fix class:** immediate local feedback (`useLinkStatus` pending state on the link, plus an `admin/loading.tsx` using the existing `Loading` skeleton). No new dependency, no architecture change. See plan Phase 1.

### N2 · P1 · Code · Touch devices get no early intent signal

- **Where:** `prefetch.tsx:211-217` (hover branch requires `pointerType === "mouse"`), `:230-233` (`pointerdown` is the earliest touch signal); viewport prefetch off at `:210`.
- **Mechanism:** on a phone every tap is a "click without hover". Route and data prefetch start at `pointerdown`, about the same moment as the click, so the user waits the full cold path. The owner "likely often on a phone" (BASELINE_AUDIT §1).
- **Evidence:** mobile first-visit click-to-content: Overview 601, Enquiries 1,561, Bookings 318, Calendar 1,251, Customers 344, Services 327, Availability 385, Website 229, Settings 223 ms (Measured, 80 ms latency, 4× CPU). Repeat after prefetch: 84 to 352 ms.
- **Fix class:** bounded warming on stronger signals available on touch: drawer open (the owner just asked for navigation), or a small idle warm of the two or three most-used destinations. Never all routes. Plan Phase 3, needs usage data and approval.

### N3 · P1 · Code + Measured (attribution inferred) · First visit to a catch-all screen downloads every admin screen (why the first destination takes long)

- **Where:** `src/app/(dashboard)/admin/[...path]/page.tsx:4-12` statically imports `WorkspaceView` (the demo path), `AppointmentList`, `Customers`, `Services`, and all five `Production*` screens. `WorkspaceView` (`workspace.tsx:7-15`) in turn imports `appointments.tsx` (1,625 lines), `directories.tsx`, `settings.tsx`. `next/dynamic` is used only for the calendar surface (`calendar-screen.tsx:19-25`).
- **Evidence:** client-reference manifest of the profile build: `[...path]` page references 742,702 raw bytes of client chunks, Overview 542,086, Calendar 510,651. The catch-all page is therefore about 200 KB raw larger than Overview. Benchmark first-visit extra JavaScript: Enquiries 180,796 B (desktop) and 189,095 B (mobile); **Bookings, Customers, Services, Availability, Website, Settings, Notifications 0**. All eight are the same catch-all page, so whichever is visited first pays; Enquiries was first. The matching time gap on mobile (Enquiries 1,561 ms vs Bookings 318 ms, both lists) supports the attribution.
- **Caveats:** manifest sizes are raw and from `.next-profile` built the same day, which may not match the working tree exactly. Chunk-level attribution with the analyzer (`evidence/analyze_client.py`) was **not run**. Whether the hover `router.prefetch` already preloads these chunks was **not tested**.
- **Fix class:** split by section (dynamic import or a per-section page segment) so only the destination's code loads; keep demo-only `WorkspaceView` out of the production path. Plan Phase 4. Overlaps BASELINE_AUDIT F6/R5.

### N4 · P1 · Measured (cause not profiled) · Client render cost after navigation on mobile

- **Evidence (0 network requests, p50):** Overview 352 ms, Calendar 272, Bookings 267, Enquiries 219, Availability 191, Customers 180 on mobile emulation vs 52 to 84 ms on desktop. Browser-paint-based: Overview 308 ms, Calendar 237, Bookings 218.
- **Where (suspected):** `overview.tsx` (438 lines, charts lazy-loaded), `calendar.tsx` / `calendar-screen.tsx`, `appointment-list.tsx` + `data-table.tsx`. Earlier React Profiler on desktop: Calendar grid 54.5 ms, Bookings table 31.3 ms commits (REACT_PROFILING_RESULTS).
- **Not done:** no profiled mobile run in this audit, so no component is blamed. This is the "page content takes longer after the route changed" cost on phones and it is unaffected by any prefetch change.
- **Fix class:** profile first, then fix the top contributors only. Plan Phase 5.

### N5 · P2 · Code · Intent prefetch cost is unmeasured and each hover costs two serverless invocations

- **Where:** `prefetch.tsx:120-205`. One hover = one `kind:"full"` RSC render of the destination plus one API call. The 65 ms dwell filters pass-through hovers; the 30 s `href` window limits repeats.
- **Missing:** hit rate, wasted bytes, and function-invocation cost in production are **not measured**. Adding a production counter is cheap and privacy-safe (route pattern only, as `/api/vitals` does).

### N6 · P2 · Code · Possible silent kill-switch in production

- `NEXT_PUBLIC_DISABLE_PREDICTIVE_PREFETCH=1` disables all admin prefetching (`prefetch.tsx:37`). Not set in the repo; production Vercel environment **not checked**. Cheap to verify and would explain an app that "feels slow" despite this code. Also inlined at build time, so a stale value needs a rebuild.

### N7 · P3 · Code · Shell re-renders every 15 s and every sidebar-context consumer re-renders with it

- `shell.tsx:107` (`useNow()` ungated), `sidebar.tsx:41-48` (non-memoised context value). Fix is gating `useNow(!owner)` and memoising the value. Effect on navigation: **not measured**, expected small.

### N8 · P3 · Code · Configuration pages share one payload shape without cross-seeding

- Settings, Availability and Website each fetch `{settings, website, blocks, revision}` from `/api/admin/configuration/<page>` under separate keys (`configuration-query.ts:36-47`). Warming one does not warm the others. Payload size: **not measured**. Low priority because `staleTime` is 5 min.

### N9 · P3 · Not a sidebar issue · Hard-load TTFB

- First `/admin` document: TTFB 642 ms desktop / 899 ms mobile because the layout awaits two DB reads and Overview awaits the dashboard before streaming (`admin/layout.tsx:26-32`, `admin/page.tsx:18-21`). Does not affect client-side sidebar clicks. Tracked as BASELINE_AUDIT F9.

### Verified as already good (do not redo)

Persistent shell; owner-scoped query keys; intent prefetch scheduler with Save-Data/2G/visibility/session-version gates; bounded endpoints (8 to 10 KB); 0-request repeat navigation; zero long tasks; flat memory; correct `Link` usage; no handler that blocks navigation; optimistic mutation rollback; Recharts and calendar already lazy-loaded.

## 6. What is not measured

| Item | Why it matters |
| --- | --- |
| Pointer-to-first-feedback time | No pending UI exists, so it is by definition "until commit". No instrument records it. |
| Click-to-navigation-start and navigation-start-to-commit split | Benchmark records click-to-content only. |
| Any timing over a real or WAN-emulated network | All existing numbers are loopback or ≤ 80 ms added latency; real RTT to `iad1` is much larger. |
| Deployed (Vercel) timings, function cold starts | Not deployed. |
| Real mobile device | None available to this audit. |
| Hover-before-click vs click-without-hover, split | The harness triggers `warm()` at pointer-down; a no-warm baseline does not exist. |
| React Profiler attribution on mobile | Not run. |
| Whether `router.prefetch` preloads route JavaScript | Not tested. |
| Prefetch hit rate and waste in production | No instrumentation outside profiling builds. |
| `NEXT_PUBLIC_DISABLE_PREDICTIVE_PREFETCH` in Vercel | Not checked. |
| Configuration, services, customers payload sizes at realistic volume | Only 211 B for the customer search fixture; services/configuration not captured. |

## 7. Constraints honoured

No application code, schema, dependency or existing uncommitted change was modified. These three reports are new files under `docs/performance-audit/`. A production build, database fixture or browser session was **not** started, because a full build is a broad action that needs your approval; Phase 0 of the plan requests it.
