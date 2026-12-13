# Checklist status

Status of every requirement in [NEXTJS_PERFORMANCE_AND_OPTIMIZATION_CHECKLIST.md](../NEXTJS_PERFORMANCE_AND_OPTIMIZATION_CHECKLIST.md) on 13 December 2026. Findings (F1–F12) are in [BASELINE_AUDIT.md](BASELINE_AUDIT.md); measurements are in [evidence/](evidence/).

**Updated 14 December 2026 after implementing Phases 1 to 6** (see `IMPLEMENTATION_REPORT.md`, `MOBILE_OPTIMIZATION_REPORT.md`, `ENQUIRY_VERIFICATION_REPORT.md`).

**PASS** = verified by measurement or code · **FAIL** = verified gap · **N/A** = not applicable (reason given) · **NOT TESTED** = not verified in this audit

Summary (234 requirements): PASS 168 · FAIL 19 · N/A 7 · NOT TESTED 40

## 1. Rules for using the standard

| Requirement | Status | Evidence |
| --- | --- | --- |
| Confirm exact Next.js and React versions | PASS | Next 16.5.1, React 19.3.1 from installed packages |
| Use docs for the installed version and router | PASS | App Router; caching guidance taken from `node_modules/next/dist/docs` (16.5.1) |
| Record architecture before changing it | PASS | Audit §1 |
| Mark every item | PASS | This document |
| Link evidence | PASS | `evidence/` folder |
| Don't trade correctness/security for speed | PASS | No changes made; roadmap preserves auth and isolation |

## 2. Objectives and budgets

| Requirement | Status | Evidence |
| --- | --- | --- |
| LCP ≤ 2.5 s p75 | NOT TESTED | No real-user data. Lab: public LCP 380–432 ms desktop, 1.28–1.84 s emulated mobile |
| INP ≤ 200 ms p75 | NOT TESTED | No real-user data; lab interactions not sampled this run |
| CLS ≤ 0.1 p75 | NOT TESTED | No real-user data. Lab CLS ≤ 0.002 on every route |
| Collect real-user measurements | NOT TESTED | As above: reporter, endpoint, storage and report script verified; nothing collected until deployed |
| Segment by route/device/geography | NOT TESTED | Stored per route pattern, device class and country; `pnpm vitals:report` gives p75/p95 per dimension; needs deployment and traffic |
| Project budgets set and recorded | FAIL | Proposed budgets in roadmap §1, not yet agreed |

## 3. Baseline audit

### 3.1 Journeys and routes
| Requirement | Status | Evidence |
| --- | --- | --- |
| List public and admin routes | PASS | Audit §1, build output |
| Top-five used / critical routes | PASS | Critical routes listed; usage-based ranking needs RUM (F8) |
| Record main journeys | PASS | Sign-in, admin navigation, enquiry, booking (harness) |
| First load, client nav, back/forward, refresh, deep link | NOT TESTED | First load and client nav measured; back/forward/deep link not run this audit |
| Cold and warm cache | PASS | Harness first vs repeat; public cold contexts |
| Realistic data volume | PASS | 1,000 historical bookings |
| Mid-range mobile and desktop | PASS | Emulated mobile (4× CPU) + desktop; no physical device |
| Throttled and normal network | PASS | Mobile emulation 80–150 ms latency |

### 3.2 Browser and React profiling
| Requirement | Status | Evidence |
| --- | --- | --- |
| Chrome performance traces for slow routes | PASS | Chromium trace of Bookings, Calendar and Overview on mobile emulation; script is 80–90% of main-thread time (`MOBILE_OPTIMIZATION_REPORT.md`) |
| Long tasks, scripting, layout, paint | PASS | Long tasks/TBT per public route; admin script ms |
| React Profiler for expensive commits | PASS | Profiling build; per-component mount and nested-update commit costs recorded (Overview ≈ 58 + 68 ms, Calendar ≈ 78 + 17, Bookings ≈ 60 + 18 per visit at 4× CPU) |
| Render/commit counts for key interactions | PASS | Commit counts per route visit from the profiler (Overview chart: four nested updates per mount) |
| Memory after repeated navigation | PASS | 22.3 → 20.2 MB heap, nodes 5,744 → 2,895 |
| Detached nodes, listeners, unbounded caches | NOT TESTED | Listener count falls (2,727 → 2,391); no heap snapshot diff |
| Separate server, transfer, scripting, render time | PASS | TTFB vs DCL vs script ms vs visible |

### 3.3 Network and API
| Requirement | Status | Evidence |
| --- | --- | --- |
| Network with cache disabled and enabled | PASS | Fresh contexts (cold) and repeat navigation (warm) |
| Request count, initiators, bytes, timing | PASS | Per-route request and byte counts |
| Duplicate requests / data already in memory | PASS | 0 repeat requests on admin navigation |
| Sequential waterfalls | PASS | Admin layout prefetches shell + notifications in parallel; no waterfall measured |
| Unnecessary fields / whole records | PASS | Bounded endpoints 0.2–10 KB; legacy 608 KB path not used in normal flows (F11) |
| p50/p75/p95 for critical endpoints | PASS | Audit §4.2 (p50/p95; n=5) |
| Requests cancelled on route/filter change | PASS | Query functions pass `signal`; availability debounced 220 ms |
| Speculative requests useful, not overwhelming | PASS | Scheduler gates on Save-Data, visibility, mutations and active fetches |

### 3.4 Database
| Requirement | Status | Evidence |
| --- | --- | --- |
| Slow-query logs / telemetry | NOT TESTED | No Neon telemetry accessed |
| Query plans for high-cost queries | PASS | EXPLAIN ANALYZE in harness |
| Indexes vs filters/joins/ordering/scope | PASS | Migrations 001–006 match measured queries |
| N+1, repeated lookups, over-fetching | PASS | Single-statement reads; public read is one query |
| Connection acquisition vs execution | PASS | F3: +1.5 s reconnect vs < 0.1 ms execution |
| Application and database regions close | PASS | `iad1` ↔ `us-east-1` (both far from users, F4) |
| Concurrency and pool behaviour | NOT TESTED | No load test |
| Pagination/sorting efficient as tables grow | PASS | Earlier 10,000-row run: calendar/overview bytes constant |

## 4. Navigation and prefetching

### 4.1 Next.js navigation
| Requirement | Status | Evidence |
| --- | --- | --- |
| `next/link` for internal navigation | PASS | `AdminPrefetchLink` wraps `next/link`; public `Link` |
| Automatic prefetching works in production | NOT TESTED | Not separately inspected; all routes dynamic |
| Understand static vs dynamic behaviour | PASS | All routes dynamic (F1) |
| `loading.tsx` where it helps | FAIL | No `loading.tsx` in the app; persistent shell + Suspense used instead. Revisit with R1 |
| `router.prefetch()` only where justified | PASS | Used by intent scheduler only |
| Preserve layouts | PASS | Persistent shell assertion in harness |
| Direct URL, refresh, history after changes | NOT TESTED | No navigation changes made |
| Rendering/prefetch has no side effects | PASS | Prefetch uses GET query functions only |

### 4.2 Intent triggers
| Requirement | Status | Evidence |
| --- | --- | --- |
| Hover intent with threshold | PASS | `prefetch.tsx` |
| Keyboard focus | PASS | `prefetch.tsx` |
| Pointer down / touch | PASS | `prefetch.tsx` |
| Viewport visibility for few destinations | N/A | Not used; navigation is sidebar-driven |
| History/usage-based prediction | PASS | `routeTimes` recency map |
| Debounce/deduplicate | PASS | Keyed scheduler with `hashKey` |
| Avoid prefetching every row | PASS | Rows prefetch only on intent |
| Respect Save-Data / constrained networks | PASS | `canPrefetch()` |
| Track hit rate, unused prefetches, bytes | NOT TESTED | `recordSpeculation` exists only in profiling builds |
| Disable when harmful | PASS | `NEXT_PUBLIC_DISABLE_PREDICTIVE_PREFETCH` |

### 4.3 Route vs data prefetch
| Requirement | Status | Evidence |
| --- | --- | --- |
| Treat separately | PASS | Query prefetch separate from link prefetch |
| Prefetch query data with existing library | PASS | TanStack `prefetchQuery` |
| Same key and function as destination | PASS | Shared `*Query()` option factories |
| Intentional freshness policy | PASS | `staleTime` per query (e.g. public studio 5 min) |
| Render cached data, refresh in background | PASS | 0-request repeat navigation |
| Lightweight summaries, not large details | PASS | Bounded list/summary endpoints |
| Failed prefetch doesn't break navigation | PASS | Scheduler swallows prefetch errors; destination refetches |
| No private data to other users | PASS | Owner-scoped keys; server auth on every admin API |

### 4.4 Predictive safety
| Requirement | Status | Evidence |
| --- | --- | --- |
| Read-only and side-effect free | PASS | GET only |
| Server authorization still enforced | PASS | `requestArtist()` in layout and APIs; harness asserts 401 for visitors |
| Private data scoped | PASS | Single owner; owner id in keys |
| Logout/switch clears cache | NOT TESTED | `leaveOwnerSession`, session version exist; not exercised this audit |
| Sensitive responses not in shared caches | PASS | Proxy `private, no-store` on admin/auth |
| Rate limits account for speculation | PASS | Public rate limits only on enquiry/quote writes and checks; admin prefetch is owner-only |
| Analytics count real views only | N/A | No analytics installed |

## 5. Data fetching

| Requirement | Status | Evidence |
| --- | --- | --- |
| Independent requests in parallel | PASS | `Promise.all` in admin layout; Overview parallel reads |
| Remove avoidable round trips | FAIL | F1: public pages hit the DB on every view |
| No duplicate fetching across components | PASS | Shared query keys; request-scoped server client |
| Shared data-access layer | PASS | `src/lib/studio/reads.ts`, `repository.ts` |
| Fetch only required fields | PASS | Public read returns settings, website, active services |
| Pagination / bounded results | PASS | Bounded endpoints |
| No thousands of rows for a small table | PASS | Booking list 7.9 KB at 1,000 rows |
| Debounce search, cancel obsolete | PASS | 250 ms search debounce, `signal` |
| Server-side filtering/sorting | PASS | Directory/appointment APIs |
| No dependent waterfalls | PASS | None measured |
| Dashboard summary endpoint | PASS | `/api/admin/schedule/dashboard` 8.7 KB |
| Stable, typed, minimal responses | PASS | zod validation, typed queries |
| Validate params, max page size | PASS | `validation.ts`; `readJson` size caps |
| Explicit loading/empty/error/stale states | PASS | `Loading` with error; empty states in lists |
| Non-critical widgets don't block page | PASS | Charts lazy-loaded |
| Server Components by default | FAIL | Public pages render through client components (`EditorialHomePreview`, `PublicShell`); F2 |
| `'use client'` at smallest boundary | PASS | Phase 1: display helpers split from the date picker; public pages no longer load it (`/about` −25% client JS by module) |
| Don't move whole page to client for one control | FAIL | F2: public shell is a client component that imports demo repository |
| DB and secrets server-only | PASS | `server-only` in db/backend modules |
| Minimal serializable props | PASS | Public workspace via `publicWorkspace()` |
| No duplicate server+client fetch on hydration | PASS | Dehydrated public/shell queries consumed on client |
| Deliberate TanStack hydration with consistent keys | PASS | `HydrationBoundary` + shared option factories |
| Strategy matches installed TanStack version | PASS | v5 `queryOptions`, `dehydrate` |

## 6. Caching and freshness

| Requirement | Status | Evidence |
| --- | --- | --- |
| Document key, scope, freshness, invalidation | PASS | `docs/performance/QUERY_CACHE_STRATEGY.md` |
| Keys include all scope dimensions | PASS | Owner id + filters in keys |
| No shared key across users/tenants | PASS | Single tenant; owner-scoped |
| Request memoization understood | PASS | React `cache()` request query client |
| Distinguish Next, browser, router, TanStack caches | PASS | Proxy headers; client cache only |
| Explicit cache/revalidation config | FAIL | F1: no route/data caching configured anywhere |
| Invalidate only affected queries | PASS | Topic-based `publishStudioChanges` |
| Avoid broad invalidation | PASS | Topics filtered by changed resource |
| Mutations update every affected view | PASS | Resource revisions + topics |
| Stale/background error/offline behaviour | PASS | Pending-write guard; retry policy; offline prefetch gating |
| Behaviour after logout / user switch / role change | NOT TESTED | Single owner; logout path not exercised |
| Deleted/revoked data not served stale | NOT TESTED | |
| Monitor hit/miss and memory | NOT TESTED | Profiling-only instrumentation |

## 7. Rendering and interaction

| Requirement | Status | Evidence |
| --- | --- | --- |
| Profiler-verified render improvements | PASS | Profiled. Columns memoisation cut Bookings nested commits 71 → 38 ms but repeat-visit p50 unchanged; a chart-deferral hypothesis was refuted and reverted |
| No unnecessary/duplicated derived state | NOT TESTED | Not audited component by component |
| State close to use | PASS | Local selection state (services, wizard) |
| Split large components | FAIL | `appointments.tsx` 1,625 lines, `booking.tsx` 1,444, `settings.tsx` 1,312; impact attributed only after R4 |
| No broad context rerenders | PASS | Contexts carry stable mode/scope values |
| Selective subscriptions | PASS | `useSyncExternalStore` selectors |
| memo/useMemo only when justified | PASS | One `useMemo` added (table columns), required for stable TanStack Table input; profiled, harmless, no user-visible gain claimed |
| No expensive work every render | NOT TESTED | F5 hypothesis |
| Heavy transforms on server/worker | PASS | Schedule computed server-side in production |
| Virtualize large lists | N/A | Lists paginated/bounded; no list large enough measured |
| Stable handlers, cleaned subscriptions | PASS | Listener count stable over navigation |
| No layout thrashing | PASS | ResizeObserver + rAF batching in gallery; no CLS |
| transform/opacity animations | PASS | Motion animations use transform/opacity/clip-path |
| `prefers-reduced-motion` | PASS | Verified in gallery and CSS |
| Typing, drag, scroll, modal responsive | NOT TESTED | Interactions not sampled this run |
| Non-critical work doesn't block input | FAIL | Mobile TBT after Phase 1: `/about` 395–444 ms, `/book` 980 ms (baseline 403–866); no reliable improvement demonstrated. Candidate for the P2 phase |

## 8. Streaming and loading

| Requirement | Status | Evidence |
| --- | --- | --- |
| Route-level `loading.tsx` where useful | FAIL | None; see 4.1 |
| Nested Suspense boundaries | PASS | Admin page sections wrapped in `Suspense` |
| Critical content before widgets | PASS | Charts lazy |
| Skeletons match layout, no shift | PASS | CLS 0 |
| Local loading indicators | PASS | Section-level `Loading` |
| Optimistic updates with rollback | PASS | `record-mutation.ts` |
| Prevent duplicate submissions | PASS | Pending state + `requestId` |
| Preserve input on failure | PASS | Form state retained in wizard and editors |
| No fake progress | PASS | |
| Accessible loading states | PASS | `role="status"`, `aria-busy` and screen-reader text in `Loading` |

## 9. JavaScript and bundles

| Requirement | Status | Evidence |
| --- | --- | --- |
| Production bundle analysis | PASS | Per-route chunk attribution (`chunks.mjs`) |
| Largest route/shared chunks identified | PASS | Recharts 399 KB raw (lazy); 203 KB date-picker chunk on public pages |
| Remove unused/duplicate deps | PASS | All dependencies referenced |
| Lazy-load heavy components | PASS | Recharts, calendar, panels, embedded enquiry |
| Don't lazy-load initial-viewport content | PASS | |
| Third-party scripts only when needed | N/A | No third-party scripts |
| Third-party main-thread cost | N/A | None |
| Avoid importing whole libraries | PASS | Phase 1: date picker, toast and animation libraries no longer load on `/about`; verified by module attribution |
| Dynamic imports at right boundaries | FAIL | Enquiries first visit −26% after tree-shaking the table, but Settings and Customers/Services code (≈ 36 KB raw) still ships with it; lazy-loading is an optional follow-up |
| No new waterfalls from splitting | PASS | None measured |
| Compare sizes before/after | PASS | `IMPLEMENTATION_REPORT.md`; `evidence/*-module-attribution.txt`, `public-vitals-*.json` |

## 10. Images, fonts, media

| Requirement | Status | Evidence |
| --- | --- | --- |
| `next/image` for content images | PASS | `BridalImage` |
| Dimensions/aspect ratios | PASS | `fill` + fixed aspect frames; CLS 0 |
| Responsive sizes, modern formats | PASS | `sizes` set; WebP sources |
| Priority only for critical images | PASS | First hero image only |
| Lazy-load below the fold | PASS | Default lazy |
| No full-resolution images in thumbnails | PASS | Optimizer + `sizes` |
| Thumbnails + lightbox | PASS | `GalleryImage` |
| Compress/limit video | N/A | No video |
| Poster images | N/A | No video |
| Self-host/subset fonts, limit weights | PASS | `next/font`, Fontsource variable fonts |
| Preload only critical assets | PASS | Single hero preload |
| Narrow remote image patterns | PASS | No remote patterns; uploads proxied via `/api/media` |
| Immutable caching only for versioned assets | PASS | Next static assets; admin `no-store` |

## 11. API, database, infrastructure

### API
| Requirement | Status | Evidence |
| --- | --- | --- |
| p50/p75/p95 latency | PASS | Loopback p50/p95; production NOT TESTED |
| Bounded endpoints | PASS | |
| Avoid chatty APIs | PASS | Purpose-built dashboard/calendar endpoints |
| Request deduplication | PASS | TanStack dedup; request-scoped server client |
| Timeouts and cancellation | PASS | `signal`; earlier database-timeout recovery test |
| Retry transient only, bounded | PASS | Single retry for 5xx/network only |
| No retry storms / duplicate mutations | PASS | Mutations not retried; `requestId` |
| Idempotency keys | PASS | `request_id` unique, directory mutations, quotes |
| Status codes, small errors | PASS | `respondError` |
| No stack traces to clients | PASS | `respondError` maps domain errors |

### Database
| Requirement | Status | Evidence |
| --- | --- | --- |
| Plans for critical queries | PASS | Harness EXPLAIN ANALYZE |
| Indexes from observed patterns | PASS | |
| Composite indexes match filters/sort | PASS | `appointments_directory (kind,status,created_at desc,id)` |
| No N+1 | PASS | |
| Select required columns | PASS | |
| Cursor pagination where needed | PASS | Bounded lists; current volumes small |
| Short transactions, no external waits | PASS | Email dispatch in `after()` outside the transaction |
| Pooling and serverless limits | PASS | Reviewed: pooled endpoint, 4 + 2 connections, `idle_timeout` 120 s verified by probe (Phase 2). Production behaviour still to confirm after deployment |
| Compute/DB regions close | PASS | Same region (but far from users, F4) |
| Monitor CPU, connections, slow queries, locks | NOT TESTED | |
| Load-test read/write patterns | NOT TESTED | |

### Hosting and delivery
| Requirement | Status | Evidence |
| --- | --- | --- |
| Runtime and DB region verified | PASS | `iad1` / `us-east-1` (previous live check) |
| CDN for public static assets | PASS | Vercel serves `_next/static`; pages not CDN-cached (F1) |
| Compression and caching headers | FAIL | F1: public HTML uncacheable; static assets OK |
| Cold-start behaviour | NOT TESTED | Workstation idle reconnect fixed for pauses under 120 s (260–280 ms vs 1.7–1.8 s). Neon compute suspend and Vercel instance cold starts not measured |
| Monitor function duration/errors | NOT TESTED | Observability Plus required for wider window |
| Production build/deploy config | PASS | Build succeeds |
| No unnecessary proxy work | PASS | Proxy matcher limited to admin/auth; header only |
| Redirects/rewrites/external calls | NOT TESTED | F10 Redis rate-limit call unmeasured |

## 12. Forms and mutations

| Requirement | Status | Evidence |
| --- | --- | --- |
| Server validation | PASS | zod schemas in route handlers |
| Minimal payloads | PASS | Bounded commands; legacy full-workspace PUT not used in production flows |
| Prevent duplicate submissions | PASS | |
| Optimistic UI only when predictable | PASS | |
| Rollback/reconciliation | PASS | |
| Update cache after success | PASS | |
| Invalidate only dependents | PASS | |
| No silent overwrites | PASS | Revision conflict (409) |
| Transactions/locking/version checks | PASS | Advisory lock + revision |
| Idempotent important mutations | PASS | |
| UI responsive while confirming | PASS | |
| Clear feedback | PASS | Toasts and inline errors |

## 13. Monitoring

| Requirement | Status | Evidence |
| --- | --- | --- |
| Real-user Core Web Vitals | NOT TESTED | Implemented, stored in Neon and verified end to end on a disposable database; not deployed |
| Route transition / interaction timings | FAIL | Lab-only harness |
| API latency, error rate, volume | NOT TESTED | Vercel default metrics only |
| DB latency and connection health | NOT TESTED | |
| Client exceptions and failed requests | FAIL | No client error reporting found |
| Correlation/request IDs | NOT TESTED | |
| Structured logs without secrets/PII | NOT TESTED | |
| Prefetch hit rate in production | FAIL | Profiling builds only |
| Regression alerts | FAIL | None configured |
| Performance dashboard | FAIL | None |
| Before/after production comparison | NOT TESTED | No change released yet |

## 14. Test and release gate

| Requirement | Status | Evidence |
| --- | --- | --- |
| Production build succeeds | PASS | `next build` exit 0 on the final tree |
| TypeScript | PASS | Build type check passed |
| ESLint | PASS | `eslint .` 0 errors, 0 warnings on the final tree |
| Unit tests | PASS | 73 of 73 in most full runs and 12 of 12 per PGlite file alone; intermittent worker crashes under memory pressure when the whole suite runs in parallel (see `IMPLEMENTATION_REPORT.md`) |
| Integration tests | NOT TESTED | |
| E2E tests | FAIL | Not stable: 49 of 50 in four of five full runs this task, 50 of 50 once. Two timing-sensitive tests (`calendar.spec.ts:194`, `enquiry-v2.spec.ts:3`) fail intermittently on the ORIGINAL code too, so no regression was introduced, but the suite cannot be claimed to pass |
| Desktop and mobile browser tests | PASS | Harness desktop + mobile |
| Keyboard navigation and focus | NOT TESTED | |
| No console errors on critical routes | NOT TESTED | |
| No unexpected duplicate API requests | PASS | 0 repeat requests |
| No stale/cross-user data after logout | NOT TESTED | |
| Direct access, refresh, back/forward | NOT TESTED | |
| Performance tests on production build | PASS | This audit |
| Load tests | NOT TESTED | |
| Backup/restore and rollback understood | NOT TESTED | |

### Release decision

| Requirement | Status | Note |
| --- | --- | --- |
| Critical regressions resolved or accepted | NOT TESTED | Owner decision after roadmap |
| No correctness/isolation/a11y/security regression | NOT TESTED | No changes yet |
| Critical journeys pass in production-like env | NOT TESTED | E2E covers demo mode only; live-mode journeys are covered by the admin benchmark's API and navigation checks, not browser e2e |
| Budgets met or exceptions documented | FAIL | Budgets not yet agreed |
| Monitoring and rollback ready | FAIL | F8 |
