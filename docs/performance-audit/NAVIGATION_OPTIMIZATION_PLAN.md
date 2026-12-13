# Navigation optimization plan

Audit date: 13 December 2026 · **Proposal only. Nothing below has been implemented. Awaiting your approval.**
Evidence: [SIDEBAR_NAVIGATION_AUDIT.md](SIDEBAR_NAVIGATION_AUDIT.md) · [NAVIGATION_PERFORMANCE_MATRIX.md](NAVIGATION_PERFORMANCE_MATRIX.md)

## 1. Principles

- **Measure first.** The reported delay cannot be sized from loopback data. Phase 0 produces the real baseline; later phases are only kept if they move it.
- **Do not rewrite architecture.** The persistent shell, TanStack Query cache, owner-scoped keys and the intent scheduler stay. Changes are additive and local.
- **No new dependencies, no schema or API contract changes.**
- **Security is unchanged.** Every new warm goes through the existing `schedulePrefetch` (owner-scoped keys, session-version abort, Save-Data/2G/visibility gates). `loading.tsx` renders no data. No client-cache `staleTimes` increase is proposed. Sign-out still performs the full navigation that disposes router and query caches.
- **No blanket prefetching.** Not all routes, not all records.

## 2. Evaluation of the options you listed

| Option | Verdict | Reason |
| --- | --- | --- |
| Intent-based route prefetching | **Already present; extend to touch** | Mouse hover (65 ms), focus and pointer-down are covered. The gap is touch (N2). |
| Hover and keyboard-focus data prefetch | **Already present** | `prefetch.tsx:146-203`, keys match screens. No change. |
| Query-cache reuse | **Already present; one small seed** | 0 requests on repeat. Optionally seed sibling configuration keys (N8, P3). |
| Parallel API requests | **Already present** | RSC and API are started together in `warm()`. Nothing to parallelise. |
| Immediate navigation feedback | **Adopt, P0** | Largest expected gain for "the click feels delayed". N1. |
| Optimized `loading.tsx` boundaries | **Adopt, P0, one file** | A single `admin/loading.tsx` using the existing `Loading` skeleton gives instant feedback on every cold admin navigation. |
| Streaming and nested Suspense | **Reject for data** | Data is client-fetched, so server streaming adds nothing. Existing Suspense stays. Moving reads into server components would put DB reads on the RSC path and give up the 0-request repeat navigation. |
| Selective component subscriptions | **Adopt, P3** | Gate `useNow`, memoise the sidebar context value (N7). Tiny. |
| Smaller route-specific JavaScript | **Adopt after verification, P1** | N3, about 200 KB raw. |
| Mobile-specific rendering | **Profile first, P1** | N4. No component is blamed yet. |
| Prefetch every route / every record | **Reject** | Wastes serverless invocations and bandwidth, hurts mobile data. |

## 3. Phases

Each phase is independently shippable and reversible. Stop after any phase.

### Phase 0 · Establish the real baseline (no code changes to the app) · ~half a day

Goal: replace guesses with numbers, and rule out an environment cause.

1. **Check the Vercel production environment for `NEXT_PUBLIC_DISABLE_PREDICTIVE_PREFETCH`** (N6). Needs your read access to project settings; I cannot see it.
2. **Production build + the existing benchmark, with extra instrumentation kept in a scratch copy of the harness** (the repo's `scripts/benchmark-navigation.mjs` already has uncommitted edits, so I will not edit it):
   - Chromium CDP network emulation at a Sri Lanka to `iad1` profile (start at 250 ms RTT, to be confirmed with a real `ping`/trace from your location) for desktop and mobile.
   - `performance.mark` at `pointerdown`, `click`, `usePathname` commit (via a `MutationObserver` on `aria-current`), first `main h1` paint, first row visible, query settled.
   - Three scenarios per route: **no warm**, **hover 150 ms then click**, **tap (touch pointer type)**; first visit and repeat; 10 samples.
   - Chrome Performance trace for Overview, Enquiries, Calendar on mobile throttling.
   - React Profiler build (`STUDIO_RENDER_BUILD=1`) for N4 attribution.
3. **Real phone**: if you can run the production URL on your phone with USB debugging, I will give you the exact capture steps. Otherwise this stays "not tested".

Needs your approval: a production build (`pnpm build`), starting the disposable PostgreSQL 19 fixture the benchmark uses (found at `C:\Program Files\PostgreSQL\19`), and a short-lived `next start` on a local port. No live database, no deploy.

Deliverable: `NAVIGATION_BASELINE_MEASUREMENTS.md` with the six phases filled in.

### Phase 1 · Immediate feedback (P0, N1) · ~1 day

| Change | File | Notes |
| --- | --- | --- |
| Pending state on sidebar and top-bar links | `src/features/admin/shell.tsx` | Add a small child component using `useLinkStatus` (built in to Next 16.5.1) inside each `AdminPrefetchLink`. Pending link gets a visual state (accent, subtle indicator) the instant the click lands; the existing `aria-current` still follows `usePathname()` so semantics are not faked. Reduced-motion respected. |
| Optimistic active highlight | `shell.tsx` | Style the pending link as `current` while `pending` is true. No extra state beyond `useLinkStatus`. |
| `loading.tsx` for the admin segment | new `src/app/(dashboard)/admin/loading.tsx` | Re-use existing `Loading` skeleton from `@/components/display`. Because the admin layout is already mounted, the fallback appears on the very first cold navigation without waiting for the server. Prefetched navigations commit immediately and never show it. |
| Mobile drawer | `shell.tsx` | Keep `onClick={close}`; verify the drawer closing does not hide the pending state (feedback must be visible after the drawer closes, so the skeleton in the main area is the primary signal on mobile). |

Risks and checks: confirm `loading.tsx` does not change `kind:"full"` prefetch behaviour (docs say the default `auto` changes, `full` fetches the whole route); confirm no skeleton flash on prefetched navigation; run existing Playwright suite (demo-mode production build, 50 tests) and axe checks; verify the skeleton does not announce twice to screen readers.

Success criteria (from Phase 0 numbers): visible response ≤ 100 ms after pointer-down on the throttled profile for every route in the no-warm scenario; no regression in repeat-navigation medians.

### Phase 2 · Make sure intent prefetch really runs (P2, N5/N6) · ~half a day

- If Phase 0 finds the kill-switch set, remove it (environment change, needs your decision).
- Add a production-safe prefetch counter (route pattern, hit or miss, bytes, no ids), reusing the `/api/vitals` privacy approach, so the next review has real hit rates. New small module, no schema.

### Phase 3 · Touch-device warming (P1, N2) · ~1 day · needs your decision on scope

Bounded options, in order of preference:

1. **Warm on drawer open (mobile).** Opening the menu is strong intent. Warm only the destinations the owner actually uses, determined from Phase 0/2 data (candidate: Enquiries, Bookings, Calendar, Overview). RSC + data for four routes is four serverless calls and about 35 KB of API data.
2. **`touchstart`-level warm.** Slightly earlier than `pointerdown`; likely 20 to 80 ms gain, measure before adopting.
3. **Idle warm of the top two routes after shell load**, gated by Save-Data, 2G and battery-saver, priority 3 in the existing scheduler.

Rejected: warming all nine items; viewport prefetch for all links.

### Phase 4 · Route-specific JavaScript (P1, N3) · ~1 to 2 days

1. Run the existing analyzer (`evidence/analyze_client.py`) on the current build to attribute the 200 KB by module, and test whether hover `router.prefetch` already preloads route chunks.
2. Split `[...path]/page.tsx` so each section loads only its own screen: use `next/dynamic` per section (pattern already used for the calendar) or one thin page per section; keep `WorkspaceView` and demo-only code out of the production import graph.
3. Add a chunk preload on hover alongside the existing `import("./calendar")` pattern, so route JS and RSC arrive together.

Success criteria: Enquiries first-visit extra JS from about 181 KB to the size of its own screen only; mobile first Enquiries click closer to Bookings' 318 ms; no change to repeat timings.

### Phase 5 · Mobile render cost (P1, N4) · scope set after profiling

Use the React Profiler build under 4× CPU for Overview, Calendar, Bookings. Fix only the largest commits. Typical candidates (hypotheses, not findings): defer below-the-fold Overview panels, virtualise or paginate long rows, memoise `DataTable` row models, avoid rendering both mobile card and desktop table trees. Each fix must show a profiler delta.

### Phase 6 · Polish (P3, bundle into Phase 1)

- `useNow(!owner)` in `shell.tsx:107`; memoise the sidebar context value (`sidebar.tsx:41-48`).
- Seed the sibling configuration keys when one configuration response arrives, if payload size justifies it (N8; measure first).

## 4. Effort, order and expected impact

| Phase | Priority | Effort | Expected effect | How it is verified |
| --- | --- | --- | --- | --- |
| 0 Baseline | prerequisite | 0.5 day | Numbers for everything else | Written report |
| 1 Immediate feedback | P0 | 1 day | Click feels responsive on every cold navigation; does not shorten server time | Phase 0 harness: pointer-down to first visual change |
| 2 Prefetch health | P2 | 0.5 day | Confirms prefetch is on; gives hit rate | Counter output |
| 3 Touch warming | P1 | 1 day | Fewer cold taps on the routes you use | Tap scenario before/after |
| 4 Route JS split | P1 | 1 to 2 days | Removes about 200 KB from the first catch-all visit | Analyzer and first-visit timing |
| 5 Mobile render | P1 | profile-dependent | Cuts 100 to 350 ms client render on phones | Profiler commit times |
| 6 Polish | P3 | 0.25 day | Small | Profiler, lint |

Expected-effect numbers are deliberately not quantified: with no WAN measurement they would be invented. Phase 0 replaces them with real targets.

## 5. Risks

| Risk | Mitigation |
| --- | --- |
| `loading.tsx` skeleton flashes on fast navigations | Only shown when not prefetched; add a ~100 ms delay in CSS only if testing shows flicker |
| Touch warming wastes data/server work | Bounded to 3 to 4 routes, Save-Data and 2G gated, counter from Phase 2 shows waste |
| Splitting `[...path]` regresses demo mode or e2e | Run the 50-test demo-mode e2e on a production build, plus `tsc`, `eslint`, vitest |
| Stale private data after sign-out | No cache lifetime change; sign-out full navigation unchanged; test sign-out then back button |
| Existing uncommitted edits (`shell.tsx`, `prefetch.tsx`, benchmark script have local changes) | Targeted edits only, no `checkout`/`stash`/format-all; re-verify prior edits after each change |

## 6. What I need from you

1. **Approve Phase 0** (production build, local PostgreSQL fixture, local `next start`, no live DB, no deploy).
2. **Approve Phase 1** (P0), which I recommend regardless of Phase 0 numbers because it is small, safe and addresses the reported symptom directly.
3. **Check or give me access to** the Vercel production env for `NEXT_PUBLIC_DISABLE_PREDICTIVE_PREFETCH`.
4. **Tell me how you mostly use the admin** (phone vs desktop, which two or three pages you open most). It decides the scope of Phases 3 and 5.
5. Whether you can test on a real phone.
6. Which of Phases 2 to 6 to approve now or after Phase 0.
