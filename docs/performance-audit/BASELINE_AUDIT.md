# Baseline performance audit

Audit date: 13 December 2026 · Audit-only: no application source was changed.
Standard: [NEXTJS_PERFORMANCE_AND_OPTIMIZATION_CHECKLIST.md](../NEXTJS_PERFORMANCE_AND_OPTIMIZATION_CHECKLIST.md) · Status per item: [CHECKLIST_STATUS.md](CHECKLIST_STATUS.md) · Plan: [OPTIMIZATION_ROADMAP.md](OPTIMIZATION_ROADMAP.md)

## 1. Project profile

| Item | Detail |
| --- | --- |
| Next.js | 16.5.1 (Turbopack build), App Router only |
| React | 19.3.1 |
| Data fetching | TanStack Query 5.108.7; server prefetch + `HydrationBoundary` for public studio, admin shell and notification summary |
| Database | Neon PostgreSQL, AWS `us-east-1`; `postgres` ^4.3.0 driver + Drizzle for some reads |
| Hosting | Vercel, function region `iad1` (US East) per the earlier live check; Blob store in Sydney |
| Auth | Better Auth, single owner account; proxy sets `Cache-Control: private, no-store` on `/admin`, `/login`, `/reset-password`, `/api/auth` |
| Tenancy | Single studio (`studio.business` id = 1). Isolation = owner-only authorization on every admin route/API |
| Users | Owner (admin, likely often on a phone); public visitors in Sri Lanka / Australia (LKR pricing, Kandy address) |
| Rendering | **Every route is dynamic** (`ƒ` in build output), including `/about`, `/contact` and `/_not-found` |
| Critical routes | Public: `/`, `/book`, `/services`, `/portfolio`. Admin: Overview, Enquiries, Bookings, Calendar, Customers, Settings |

## 2. Method and environment

| Run | Setup | Evidence |
| --- | --- | --- |
| Admin desktop | Production build (`STUDIO_PROFILE_BUILD=1`, separate `.next-profile`), existing `scripts/benchmark-navigation.mjs`, disposable loopback PostgreSQL 19, 1,000 historical bookings, random-password test owner, Chromium 1440×900, 5 samples | [admin-desktop-1000rows.json](evidence/admin-desktop-1000rows.json) |
| Admin mobile | Same harness, `BRIDAL_BENCH_NETWORK=mobile` (390 px, 80 ms latency, 4× CPU), 3 samples | [admin-mobile-1000rows.json](evidence/admin-mobile-1000rows.json) |
| Public pages | Same production build via `next start` on the workstation reading the **live Neon database** (read-only GETs; no enquiry submitted). Desktop and mobile (4× CPU, 150 ms latency, 1.6 Mbps), 3 cold-cache runs per route | [public-vitals.json](evidence/public-vitals.json), [public-vitals.mjs](evidence/public-vitals.mjs) |
| Idle reconnect | 6 back-to-back requests, then 25 s idle, ×2 rounds, `/api/studio` and `/about` | [idle.mjs](evidence/idle.mjs) |
| Bundle attribution | Production chunks loaded per route, fingerprinted by library markers | [chunks.mjs](evidence/chunks.mjs) |

**Limits.** The workstation is in Sri Lanka and the database in `us-east-1`, so public-page TTFB here ≈ real-user distance, but the deployed server sits next to the database; absolute server-to-database numbers in production will be lower. No deployed (Vercel) measurement, real-user data, physical-device test or load test was performed in this audit. Throttled runs are Chromium emulation.

## 3. Already implemented correctly (do not re-implement)

- Persistent admin shell; sidebar navigation made **0 network requests** on repeat visits (p50) and **0 full-workspace reads** on every route.
- Bounded admin endpoints: booking list 7.9 KB, dashboard 8.7 KB, calendar 10.3 KB (vs 608 KB full workspace).
- Scoped query keys including the owner id; intent-based prefetch scheduler that honours Save-Data/2G, visibility and session version (`src/features/admin/prefetch.tsx`).
- Server prefetch + selective dehydration for shell and notification summary (`src/app/(dashboard)/admin/layout.tsx`); request-scoped `QueryClient` via React `cache()`.
- Heavy admin views already lazy-loaded with `next/dynamic` (Recharts 399 KB raw chunk, calendar, panels).
- Indexes match observed patterns; measured plans use them (e.g. index-only scan on `appointments_range`).
- Revision conflict checks, `requestId` idempotency, `pg_advisory_xact_lock` on writes, optimistic updates with rollback.
- No layout shift measured anywhere (CLS ≤ 0.002); stable memory over repeated navigation (22.3 → 20.2 MB heap, DOM nodes 5,744 → 2,895).
- `next/image` with `sizes` for all photography; self-hosted fonts via `next/font`/Fontsource; `prefers-reduced-motion` respected.

## 4. Measurements

### 4.1 Admin navigation (loopback database, 1,000 historical bookings)

| Route | Desktop first | Desktop repeat p50 / p95 | Mobile first | Mobile repeat p50 / p95 | First-visit extra JS (encoded) |
| --- | ---: | ---: | ---: | ---: | ---: |
| Overview | 80 ms | 79.6 / 124.5 ms | 601 ms | **352 / 363 ms** | 0 |
| Enquiries | 271 ms | 61.0 / 138.4 ms | **1,561 ms** | 219 / 244 ms | **181–189 KB** |
| Bookings | 83 ms | 68.3 / 90.5 ms | 318 ms | **267 / 273 ms** | 0 |
| Calendar | 394 ms | 84.0 / 96.1 ms | **1,251 ms** | **272 / 286 ms** | 74 KB |
| Customers | 90 ms | 57.6 / 60.9 ms | 344 ms | 180 / 183 ms | 0 |
| Services | 82 ms | 54.2 / 55.2 ms | 327 ms | 143 / 167 ms | 0 |
| Availability | 81 ms | 61.0 / 80.3 ms | 385 ms | 191 / 195 ms | 0 |
| Website | 57 ms | 52.8 / 53.6 ms | 229 ms | 103 / 136 ms | 0 |
| Settings | 60 ms | 52.1 / 52.7 ms | 223 ms | 123 / 133 ms | 0 |
| Notifications | 58 ms | 52.0 / 91.7 ms | 199 ms | 84 / 103 ms | 0 |

Repeat-visit network requests were 0 (p50) for every route in both runs, so mobile repeat times are client render cost.

| Admin document load | Desktop | Mobile |
| --- | ---: | ---: |
| TTFB (first request after sign-in) | 642 ms | 899 ms |
| DOMContentLoaded | 674 ms | 2,222 ms |
| Content visible | 1,001 ms | **4,035 ms** |
| Initial JS (encoded) | 302 KB | 302 KB |
| Script execution | 97 ms | 340 ms |
| Long tasks by sample point | 0 | 0 |
| Sign-in (incl. password hashing) | 754 ms | 1,014 ms |

### 4.2 API and database (loopback)

| Endpoint | p50 / p95 | Bytes |
| --- | ---: | ---: |
| Public studio | 39.7 / 65.3 ms | 3,656 |
| Shell | 31.0 / 37.6 ms | 179 |
| Notification summary | 24.4 / 81.8 ms | 32 |
| Booking list | 12.7 / 13.3 ms | 7,939 |
| Customer search | 9.1 / 10.1 ms | 211 |
| Enquiry / booking detail | 13.7 / 41.6 · 12.3 / 12.7 ms | ~7.8 KB |
| Dashboard / calendar | 11.7 / 16.3 · 10.9 / 24.4 ms | 8.7 / 10.3 KB |
| Day / month availability | 19.4 / 33.9 · 36.3 / 39.5 ms | 1.2 / 0.8 KB |
| Full workspace (legacy) | 40.1 / 43.4 ms | **608,421** |

SQL execution (EXPLAIN ANALYZE, p50): session lookup < 0.1 ms; booking window < 0.1 ms (index-only scan `appointments_range`); booking-day counts < 0.1 ms; full-history JSON aggregate 7.8 ms. API latency on loopback is dominated by application work, not SQL.

### 4.3 Public pages (production build → live Neon)

| Route | TTFB p50 (max) | LCP desktop / mobile | Mobile TBT p50 | Long tasks (mobile) | JS encoded | CLS |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| `/` | 267 ms (1,984 cold) | 432 / 1,512 ms | 443 ms | 3 | 300 KB | 0 |
| `/services` | 255 ms | 420 / 1,348 ms | 475 ms | 4 | 296 KB | 0 |
| `/portfolio` | 253 ms | 432 / 1,796 ms | 403 ms | 3 | 296 KB | 0 |
| `/about` | 248 ms | 424 / 1,684 ms | 490 ms | 4 | 296 KB | 0 |
| `/contact` | 250 ms | 380 / 1,284 ms | 445 ms | 4 | 296 KB | 0 |
| `/book` | 256 ms | 424 / 1,512 ms | **866 ms** | 6 | 358 KB | 0.002 |

All routes: 34 KB CSS, 58 KB fonts. `/about` loads 14 scripts, 923 KB raw.

### 4.4 Database connection idle behaviour (workstation → us-east-1)

| Route | Warm requests | After 25 s idle | Next request |
| --- | --- | ---: | ---: |
| `/api/studio` | 248–260 ms | 1,737 / 1,816 ms | 257 / 251 ms |
| `/about` | 255–281 ms | 1,722 / 1,791 ms | 258 / 260 ms |

Reproduced in 4 of 4 rounds: ≈ +1.5 s per request after the 20 s `idle_timeout`.

## 5. Findings

Findings are split into **Measured**, **Code inspection** and **Hypothesis**. Severity per checklist §15.

### F1 · P1 · Measured — Public pages are fully dynamic and read the database on every view
- **Routes:** `/`, `/services`, `/portfolio`, `/about`, `/contact` (and `/_not-found`).
- **Files:** `src/app/layout.tsx:18` (`await connection()` in the root layout); `src/features/public/hydration.tsx` (layout awaits `readPublicStudio`); `src/app/(public)/page.tsx`.
- **Root cause:** `connection()` in the root layout opts every route out of prerendering; the public layout then awaits a Neon read before any HTML is sent. Public content changes only when the owner edits settings, services or the website.
- **Evidence:** build output marks all 32 routes `ƒ`; public TTFB 248–267 ms warm, 1,984 ms on a cold connection; 1.7–1.8 s after idle (§4.4). Earlier live probes: Sydney 1.7–2.0 s, Negombo 646 ms total ([previous baseline](../performance/PERFORMANCE_BASELINE.md)).
- **Recommendation:** serve marketing pages from the cache with on-demand invalidation when the owner saves settings/services/website; keep `connection()` only where request data is genuinely needed (admin, `/book` availability, quotes). See roadmap R1.
- **Expected impact:** TTFB for marketing pages no longer depends on function cold start or Neon; repeat visitors served from Vercel's CDN. To be quantified after change.
- **Verification:** build output shows these routes as static/ISR; repeat `public-vitals.mjs` and an idle-reconnect run; confirm an admin service edit appears on `/services`.

### F2 · P1 · Measured — Every public page ships date-picker, form, demo and admin-shared code
- **Routes:** all public routes (shell is `src/features/public/site.tsx`).
- **Files:** `src/components/shared.tsx:6` imports `ScheduleInput` (`src/components/schedule-input.tsx` → `react-day-picker`, `date-fns/locale`, Radix popover) even though `site.tsx` only needs `Loading`, `Duration`, `Media`; `site.tsx:17` imports `@/lib/repository` → `./seed` + IndexedDB demo store; `site.tsx:7` imports `publicSeed`; `src/app/layout.tsx` mounts `sonner` and admin CSS globally.
- **Evidence:** `/about` loads 296 KB encoded / 923 KB raw JS across 14 files; one 203 KB-raw chunk contains react-day-picker + date-fns + Radix + lucide; a 24.8 KB react-hook-form chunk and a 27.5 KB seed chunk also load. Mobile TBT 403–490 ms on text-only pages with 3–4 long tasks.
- **Recommendation:** split the shared barrel so display helpers don't import `ScheduleInput`; remove the demo repository/seed from the production public path (load demo code only in demo mode). Roadmap R2.
- **Expected impact:** smaller JS and less main-thread work on every public page; size to be measured.
- **Verification:** `chunks.mjs` per route, `public-vitals.mjs` mobile TBT, bundle comparison before/after.

### F3 · P1 · Measured (magnitude in production: hypothesis) — Database connections are dropped after 20 s idle
- **Routes:** every server-rendered route and API.
- **File:** `src/lib/backend/db.ts:9-23` — two pools (`max 4` and `max 2`), both `idle_timeout: 20`.
- **Root cause:** for a low-traffic studio site most requests arrive after > 20 s of quiet, so they pay TCP + TLS + Neon authentication again. Two separate pools can each pay this on one request.
- **Evidence:** §4.4, +1.5 s per request after idle from the workstation, 4/4 rounds. The production function is in the same region as Neon, so the cost there is smaller but not measured; Neon compute auto-suspend is a separate, unmeasured cold path.
- **Recommendation:** measure in production first (Vercel function duration after idle), then lengthen `idle_timeout`/add `max_lifetime`, and consider sharing one pool. Roadmap R3. Largely mooted for marketing pages by F1.
- **Verification:** repeat `idle.mjs` locally and an equivalent probe against the deployment.

### F4 · P1 · Hypothesis (previous measurements) — Compute and database are far from the users
- **Scope:** all routes. Vercel `iad1` + Neon `us-east-1`; users in Sri Lanka and Australia.
- **Evidence:** earlier live probes (Sydney 1.7–2.0 s, Negombo 646 ms); every uncached request crosses the Pacific/Indian Ocean twice. No real-user data exists to confirm user distribution.
- **Recommendation:** collect real-user Web Vitals by country (R6) before deciding; if confirmed, move **both** the function region and Neon to the same Asia-Pacific region (e.g. Singapore). Moving only one makes things worse. Infrastructure change, owner approval required. Roadmap R7.

### F5 · P2 · Measured — Mobile admin first load and render-bound navigation
- **Routes:** `/admin` (first load), Overview, Bookings, Calendar, Enquiries.
- **Files:** `src/features/admin/overview.tsx`, `appointment-list.tsx`, `calendar.tsx`/`calendar-screen.tsx`, `data-table.tsx`.
- **Evidence:** mobile first load visible at 4,035 ms (DCL 2,222 ms, 302 KB JS, 340 ms script). Repeat visits with **zero** network: Overview 352 ms, Calendar 272 ms, Bookings 267 ms p50. Desktop equivalents are 68–84 ms, so cost scales with CPU. Earlier React Profiler run: Calendar grid 54.5 ms and Bookings table 31.3 ms initial commits on desktop ([REACT_PROFILING_RESULTS](../performance/REACT_PROFILING_RESULTS.md)).
- **Root cause:** not attributed to a component in this audit (no profiling build was run). Leading hypotheses: full table/calendar render on every visit instead of reusing retained trees, and chart layout work on Overview.
- **Recommendation:** run the existing profiling build (`--profile` + `NEXT_PUBLIC_STUDIO_RENDER_PROFILE=1`) under mobile emulation to attribute commits, then fix only the top contributors. Roadmap R4. Raise to P1 if the owner mainly uses a phone.

### F6 · P2 · Measured — First visits to Enquiries and Calendar download large route code
- **Evidence:** Enquiries first visit loads 181 KB (desktop) / 189 KB (mobile) of new JS: 271 ms desktop, 1,561 ms mobile. Calendar 74 KB: 394 ms / 1,251 ms.
- **Files:** `src/features/admin/appointment-list.tsx`, `appointments.tsx` (1,625 lines), `quote-panel.tsx`, `zod` schemas in shared chunks.
- **Root cause:** not yet attributed per module. Code that may belong only to the detail/quote editor likely ships with the list.
- **Recommendation:** attribute with a chunk report, then lazy-load detail-only editors; optionally warm the route code on idle after the shell loads. Roadmap R5.

### F7 · P2 · Measured — `/book` wizard has the heaviest main-thread cost
- **Route:** `/book` (and the embedded enquiry on `/`).
- **File:** `src/features/public/booking.tsx` (1,444-line client component, `zod`, availability calendar).
- **Evidence:** 358 KB JS; mobile TBT 866 ms with 6 long tasks (highest of any route).
- **Recommendation:** lands partly with R2; then profile the first render and defer later wizard steps. Roadmap R5.

### F8 · P2 · Code inspection — No real-user monitoring
- No `useReportWebVitals`, Speed Insights or equivalent. Checklist §2 budgets and §13 cannot be verified from production. Roadmap R6.

### F9 · P3 · Not tested — Admin document TTFB
- 642 ms (desktop) / 899 ms (mobile) on loopback for the first `/admin` request after sign-in (auth, shell and notification prefetch). Likely includes first-request module loading; warm TTFB was not isolated. Measure before acting.

### F10 · P3 · Hypothesis — Rate limiting adds a Redis round trip to each availability check
- `src/app/api/enquiry/route.ts:42` calls `rateLimit` (Upstash) before every availability `PUT`. Earlier workstation pings took 264–704 ms; the Redis region is unknown. Measure with server timing in production before changing.

### F11 · P3 · Code inspection — Legacy full-workspace path still reachable
- `/api/workspace` (608 KB, 40 ms loopback) is used only by demo mode and the `commit()` fallback in `booking.tsx:459` when the availability service is offline (a public visitor would receive 401). Not a performance issue in normal flows; candidate for a later clean-up, with no change proposed now.

### F12 · P3 · Code inspection — Global admin CSS and Inter font on public pages
- `src/app/layout.tsx` imports `globals.css`, `studio.css` and Inter for every route; public pages download 34 KB CSS and 58 KB fonts. Minor; revisit after R2.

## 6. Not measured in this audit

Deployed (Vercel) timings, real-user Core Web Vitals, physical devices, concurrency/load tests, Neon compute cold start, React Profiler component attribution, back/forward and sign-out cache behaviour. These are listed as NOT TESTED in the checklist status.
