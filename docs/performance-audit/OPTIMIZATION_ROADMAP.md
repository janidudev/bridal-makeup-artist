# Optimization roadmap

Proposed work from [BASELINE_AUDIT.md](BASELINE_AUDIT.md). **Nothing here is approved or implemented.** Each item is one logical change, verified against the recorded baseline before the next begins. Expected impacts are directions to verify, not measured results.

## 1. Proposed budgets (for owner agreement)

| Metric | Proposed budget | Baseline |
| --- | --- | --- |
| Public LCP, mobile p75 (real users) | ≤ 2.5 s | Not measured (lab 1.28–1.84 s emulated) |
| Public TTFB, cached marketing page | ≤ 200 ms at the user's nearest edge | 248–267 ms warm, 1.7–2.0 s after idle (workstation) |
| Public JS on a text page (encoded) | ≤ 180 KB | 296 KB |
| Public mobile TBT (4× CPU) | ≤ 200 ms | 403–490 ms; `/book` 866 ms |
| Admin repeat navigation, mobile p50 | ≤ 200 ms | 84–352 ms |
| Admin first load visible, mobile | ≤ 2.5 s | 4.0 s |
| Admin API p95 (loopback) | ≤ 100 ms | 10–82 ms ✔ |
| CLS | ≤ 0.1 | ≤ 0.002 ✔ |
| Heap after repeated navigation | No growth | 22.3 → 20.2 MB ✔ |

## 2. Prioritized work

| # | Priority | Finding | Change | Risk | Needs approval for |
| --- | --- | --- | --- | --- | --- |
| R1 | P1 | F1 | Cache public marketing pages with on-demand invalidation | Medium | Rendering/caching architecture |
| R2 | P1 | F2 | Stop shipping the date picker, demo store and seed to public pages | Low | Code change only |
| R3 | P1 | F3 | Measure, then tune database connection lifetime | Low | Config change |
| R6 | P2 (do early) | F8 | Real-user Web Vitals reporting | Low | Possibly a dependency |
| R4 | P2 | F5 | Profile and fix mobile admin render cost | Low–Medium | Code change only |
| R5 | P2 | F6, F7 | Attribute and split first-visit route code; defer later wizard steps | Low–Medium | Code change only |
| R7 | P1 (decision) | F4 | Evaluate moving compute + database closer to users | High | Infrastructure, cost |
| R8 | P3 | F9–F12 | Measure admin TTFB and rate-limit cost; tidy global CSS/fonts | Low | — |

Recommended order: **R2 → R3 → R6 → R1 → R4 → R5**, with R7 decided once R6 has collected data. R2 and R3 are small and isolated. R1 is the largest win but touches rendering architecture, so it should land on a measured baseline that already includes R2.

## 3. Details

### R1 · Cache public marketing pages (F1)
- **Observed:** all public routes are dynamic; each view waits on a Neon read (248–267 ms warm, 1.7–2.0 s after idle from the workstation).
- **Root cause:** `await connection()` in `src/app/layout.tsx:18`; `PublicStudioHydration` awaits `readPublicStudio` in `src/app/(public)/layout.tsx`.
- **Proposed change (smallest option):**
  1. Move `connection()` out of the root layout into the layouts/pages that need request-time data (admin layout, `/book`, `/quote/[token]`, auth pages).
  2. Cache `readPublicStudio` under a `public-studio` tag. In Next 16.5 tags attach through `'use cache'` + `cacheTag` (requires `cacheComponents: true` with `partialPrefetching`); confirm against `node_modules/next/dist/docs` before choosing between that and the legacy route-segment model.
  3. In the route handlers that save settings, services and website content, call `revalidateTag('public-studio', { expire: 0 })` so owner edits show on the next request.
- **Trade-offs:** enabling `cacheComponents` changes navigation (React `<Activity>` keeps hidden routes mounted) app-wide, so it needs a full regression pass on admin flows. Public availability and enquiries stay dynamic through their APIs.
- **Expected benefit:** marketing-page TTFB independent of function cold start and Neon; DB load from public traffic close to zero.
- **Verification:** build output shows static/ISR markers for `/`, `/about`, `/contact`, `/portfolio`, `/services`; rerun `evidence/public-vitals.mjs` and `evidence/idle.mjs`; edit a service in admin and confirm `/services` updates; confirm admin routes still return `private, no-store`.
- **Rollback:** revert the commit; routes return to dynamic rendering.

### R2 · Remove admin/demo code from public bundles (F2)
- **Observed:** `/about` ships 296 KB encoded JS (923 KB raw) including `react-day-picker`, `date-fns`, the Radix popover, form code and the demo seed; mobile TBT 403–490 ms.
- **Root cause:** `src/components/shared.tsx` re-exports display helpers and imports `ScheduleInput`; `src/features/public/site.tsx` imports `@/lib/repository` (IndexedDB demo store + `seed`) and `publicSeed`.
- **Proposed change:** move `ScheduleInput` usage behind its own import (or a `next/dynamic` boundary inside `Input` for date/time types) so `Loading`/`Duration`/`Media` don't pull it; in the public shell, read production data through `publicStudioQuery` directly and load the demo repository/seed only in demo mode via dynamic import. No behaviour change.
- **Expected benefit:** smaller public JS and fewer long tasks on every public page; the size of the saving is to be measured.
- **Verification:** `evidence/chunks.mjs` on `/about` no longer lists the date-picker or seed chunks; `public-vitals.mjs` JS bytes and mobile TBT before/after; demo mode still works locally.
- **Rollback:** revert the commit.

### R3 · Database connection lifetime (F3)
- **Observed:** +1.5 s per request after 25 s idle (workstation → `us-east-1`, 4/4 rounds).
- **Root cause:** `idle_timeout: 20` on both pools in `src/lib/backend/db.ts`; two pools per instance.
- **Proposed change:** first measure in production (function duration for the first request after ≥ 30 s idle). If confirmed, raise `idle_timeout` (e.g. 120–300 s) with a `max_lifetime`, and evaluate sharing one pool, keeping the Drizzle codec separation the code comment requires. Stay within Neon's pooled connection limits.
- **Trade-offs:** more idle connections held per warm instance; check Neon limits.
- **Verification:** `evidence/idle.mjs` locally; same probe against the deployment; watch Neon connection count.
- **Rollback:** restore the previous values.

### R4 · Mobile admin render cost (F5)
- **Observed:** repeat Overview 352 ms, Calendar 272 ms, Bookings 267 ms on emulated mobile with zero network; first load 4.0 s.
- **Proposed change:** run the existing profiling build (`next build --profile`, `NEXT_PUBLIC_STUDIO_RENDER_PROFILE=1`, `BRIDAL_BENCH_NETWORK=mobile`) to attribute commits; fix only the top contributors (for example avoid rebuilding table/calendar models when cached data hasn't changed, or defer chart layout).
- **Verification:** harness mobile repeat p50 per route; React Profiler commit durations before/after.
- **Rollback:** per-change revert.

### R5 · First-visit route code and `/book` main thread (F6, F7)
- **Observed:** Enquiries first visit +181–189 KB JS (1.56 s mobile); Calendar +74 KB (1.25 s mobile); `/book` 358 KB, mobile TBT 866 ms.
- **Proposed change:** produce a module-level chunk report for the Enquiries and `/book` routes; lazy-load detail-only editors (quote panel, appointment editor) from the list route; warm the route code on idle after the admin shell loads; defer later wizard steps on `/book`.
- **Verification:** harness `firstIncrementalJsBytes` and first-visit times; `public-vitals.mjs` for `/book`.

### R6 · Real-user monitoring (F8)
- **Proposed change:** report Web Vitals per route and country, either with Next's built-in `useReportWebVitals` sending to a small endpoint (no new dependency), or Vercel Speed Insights (new dependency, owner approval). Exclude personal data.
- **Why early:** it gives the before/after evidence for R1–R5 and decides R7.

### R7 · Region placement (F4) — decision, not a code change
- **Observed (earlier probes):** Sydney 1.7–2.0 s, Negombo 646 ms against `iad1`.
- **Proposal:** once R6 shows where users are, evaluate moving **both** the Vercel function region and the Neon project to one Asia-Pacific region (e.g. Singapore). Moving only one adds a cross-ocean hop to every query. Requires a Neon migration plan, downtime window and owner approval.

### R8 · Low-priority measurements (F9–F12)
- Isolate warm admin TTFB (auth + prefetch) on loopback; add server timing around the Upstash rate-limit call on `PUT /api/enquiry`; after R2, re-check whether public pages still need `studio.css` and Inter. No change proposed until measured.

## 4. Release gate for each item

Production build, typecheck, lint, affected unit tests and the e2e journeys must pass. The e2e suite currently has known failures (see [CHECKLIST_STATUS.md](CHECKLIST_STATUS.md) §14), which need fixing or explicit acceptance first. Re-run the relevant evidence script, append before/after numbers to this folder, and confirm admin responses keep `private, no-store`.
