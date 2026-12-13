# Mobile admin optimization report

Scope from the brief: Enquiries first-visit JavaScript, Overview rendering, Calendar rendering, Bookings rendering. Raw data is in [evidence/](evidence/). Baseline is [BASELINE_AUDIT.md](BASELINE_AUDIT.md) findings F5 and F6.

## Result in one paragraph

One change delivered a measurable improvement: **the Enquiries first visit on a throttled phone is about 26% faster (1,506 → 1,116 ms) and downloads 17.7 KB less JavaScript**, because the data table no longer ships every TanStack Table feature. Customers' first visit improved about 12% for the same reason. **Overview, Calendar and Bookings repeat visits did not change measurably.** I tested one hypothesis for Overview and it was wrong, so I reverted it. I found no safe, evidence-backed change for the Calendar. Desktop is unchanged.

## Test conditions (what these numbers are and are not)

- Production build, the repository's own harness (`scripts/benchmark-navigation.mjs`), a disposable local PostgreSQL with 1,000 historical bookings, authenticated Chromium.
- "Mobile" is **Chromium emulation**: 390 px viewport, 80 ms added latency, 4× CPU slowdown. **No physical device was available, so no real-device test was done.**
- Each variant was built and measured **twice in the same session**, alternating, so drift between sessions does not contaminate the comparison. Five samples per route per run.
- Noise: identical code differs by roughly ±15 ms run to run on repeat visits. Anything inside that is reported as "no change".
- **The machine was shared.** Other tools were running on it during this session (your dev server, and processes from another tool that I did not start, including a `next start` on port 3140 and a script called `nav-phases.mjs`). That adds noise I could not remove. The A/B design reduces but does not eliminate its effect.
- "Before" (V0) is the original table and column code rebuilt on top of the current tree. The original audit baseline (`admin-mobile-1000rows.json`) is shown for reference, but it was taken earlier in the day on a quieter machine, so V0 vs V1 is the fair comparison.

## What was investigated first

### 1. Where mobile time goes (Chromium trace, `evidence/mobile-profile-before.json`, traced profile build)

Main-thread time during repeat navigations (the first three of six traced visits per route are shown; I did not keep the full trace):

| Route | Script | Style and layout | Paint |
| --- | ---: | ---: | ---: |
| Bookings | 235, 338, 440 ms | 15, 65, 80 ms | 6, 37, 13 ms |
| Calendar | 308, 373 ms (third not recorded) | 52, 62 ms | 11, 15 ms |
| Overview | 431, 446 ms (third not recorded) | 90, 81 ms | 14, 5 ms |

(Traced runs inflate absolute times; the proportions are what matter.) **JavaScript execution is roughly 80–90% of main-thread time in every sample**, almost all of it inside React rendering. CSS, layout and paint are not the lever.

### 2. Which components cost what (React Profiler boundaries, mobile 4× CPU, per visit)

| Screen | Mount commit | Follow-up "nested" updates | Notes |
| --- | ---: | ---: | --- |
| Overview | ≈ 58 ms | ≈ 68 ms | Almost all the follow-up cost is the chart: four re-renders per mount, up to 44 ms each |
| Calendar | ≈ 78 ms | ≈ 17 ms | Post-mount updates come from layout effects inside the vendored ReUI calendar |
| Bookings | ≈ 60 ms | ≈ 18 ms | |

### 3. Why the Enquiries first visit is heavy (`analyze_diff.py`, module attribution)

Code that the Enquiries route loads and the Overview route does not: **195 KB raw**, of which **`@tanstack/table-core` was 102 KB (52%)**. The data table used `useLegacyTable`, TanStack Table's v8-compatibility bridge, which registers every table feature and so cannot be tree-shaken. The library's own migration guide describes it as a temporary bridge that "bundles every feature, can exceed the v8 bundle, and is not the target architecture."

## Changes made

| File | Change |
| --- | --- |
| `src/features/admin/data-table.tsx` | Migrated from `useLegacyTable` to the native `useTable`, registering only the features the lists use (core, sorting, pagination) with the client row models needed by demo mode. Production lists keep server-side sorting and paging (`manualSorting`, `manualPagination`). Column type is now `ColumnDef<typeof features, T>`; `getVisibleCells` became `getAllCells` and `getState()` became `table.state`, as the guide specifies. Earlier uncommitted edits in this file preserved |
| `src/features/admin/appointment-list.tsx` | The six column definitions were rebuilt on every render. They are now built once per kind and settings (`appointmentColumns`, memoised), because TanStack Table rebuilds its column model whenever it receives a new array |

No dependency, query, prefetch, mutation, optimistic-update or caching code was touched. `@tanstack/react-table` was already installed.

## Results

### Bundle (deterministic)

| | Before | After | Change |
| --- | ---: | ---: | ---: |
| Route-specific code, Enquiries vs Overview (raw) | 195,328 B | 121,593 B | **−37.7%** |
| `@tanstack/table-core` within that (raw) | 101,636 B | 28,482 B | **−72%** |
| Enquiries first-visit JavaScript, encoded, mobile | 189,116 B | 171,443 B | **−17,673 B (−9.3%)** |
| Same, desktop | 180,818 B | 163,144 B | −17,674 B |

### Mobile timing (A/B, two runs each, averages, `evidence/ab-mobile-v0-run*.json` vs `ab-mobile-v1-run*.json`)

| Route | First visit before → after | Repeat p50 before → after | Verdict |
| --- | ---: | ---: | --- |
| **Enquiries** | **1,506 → 1,116 ms (−26%)** | 183.9 → 164.8 ms (−10%) | **Improved** |
| **Customers** | 316 → 278 ms (−12%) | 171.2 → 165.2 ms (−3%) | Improved first visit |
| Bookings | 374 → 400 ms (+7%) | 228.0 → 232.5 ms (+2%) | No change (first-visit difference is about 26 ms in both runs; I cannot rule out a small real cost and I do not claim a gain) |
| Calendar | 1,315 → 1,346 ms (+2%) | 267.0 → 274.0 ms (+3%) | No change |
| Overview | 542 → 538 ms (−1%) | 310.9 → 315.3 ms (+1%) | No change |
| Services | 259 → 268 ms | 144.2 → 142.1 ms | No change |

Against the original audit baseline (earlier, quieter machine) the same routes read: Enquiries first visit 1,561 → 1,116 ms, repeat 218.6 → 164.8 ms; Bookings repeat 266.9 → 232.5 ms; Overview repeat 352.4 → 315.3 ms; Calendar repeat 271.5 → 274.0 ms. Most of that movement between the audit and V0 happened with **no code change**, which is why I rely on V0 vs V1.

First `/admin` document on mobile: 4,035 ms (audit), 3,631 / 3,678 ms (V0), 3,915 / 3,692 ms (V1): **unchanged by this work.**

### Desktop (two V1 runs vs four earlier runs on the previous code)

Repeat p50 is identical to within 1–2 ms on all ten routes (for example Bookings 62.4–66.9 ms vs 66.2–68.1 ms, Overview 79.3–79.6 vs 79.0–82.8). Enquiries first-visit JavaScript fell by the same 17.7 KB. Zero failed API calls and zero full-workspace reads. (Calendar's desktop first visit read about 144 ms in both V1 runs against about 400 ms before; that route's code is unchanged, so I attribute it to prefetch timing and make no claim.)

## Hypothesis tested and refuted: defer the Overview chart

I assumed the Recharts chart sat below the fold on a phone and could render only when scrolled near. I implemented it, then checked placement directly: on a 390×844 phone the chart's top is at **y = 785, inside the viewport**, and on a short 360×640 phone it falls within the 300 px look-ahead, so it rendered immediately either way. The change had no effect in the main scenario, so **I reverted it** (a targeted reverse of my own edit; the file is back to its earlier uncommitted state).

## What I did not change, and why

- **Overview (≈ 310 ms mobile repeat).** The follow-up cost is Recharts re-rendering itself four times on mount while its container measures (≈ 64 ms per visit at 4× CPU). The chart is already `memo`ised, has animation disabled and receives memoised data. I found no safe lever short of replacing or restructuring the chart.
- **Overview's clock.** The screen re-renders every 15 s (`useNow`), a 32–54 ms commit on a phone each time. Slowing it would change how fresh "open now" and hold-expiry displays are, which is a product decision, not a performance fix.
- **Calendar (≈ 270 ms).** Its post-mount updates originate in the vendored ReUI calendar (about 12,700 lines: scroll positioning and resize layout effects). Editing vendored internals is a broad change I was told to avoid.
- **Bookings rendering.** Memoising the columns cut React's "nested update" commits on Bookings from 71 ms to 38 ms in the traced profile, but the repeat-visit median did not move (228 → 233 ms). I kept the change because TanStack Table requires stable columns and it is harmless, but **I did not demonstrate a user-visible gain**.

## Suggested next steps (not started)

1. **Lazy-load the admin sections that share the catch-all route.** Settings (22 KB raw) and Customers/Services (14 KB raw) ride along in the Enquiries first-visit bundle. Estimated saving about 9 KB encoded, so modest.
2. **Chart replacement or a lighter chart for Overview**, if mobile Overview matters to you; this is the largest remaining single item.
3. **A real-device test** on the phone the owner actually uses. Emulation cannot capture memory limits, thermal throttling or real network behaviour.
4. **First `/admin` load on mobile (≈ 3.7 s)** was not part of this scope and is unchanged.

## Verification

| Check | Result |
| --- | --- |
| TypeScript, ESLint (whole repository) | Pass, 0 errors, 0 warnings |
| Unit tests | 73 of 73 pass when run alone; see "Test reliability" in `IMPLEMENTATION_REPORT.md` for intermittent worker crashes under memory pressure |
| Production build | Pass |
| E2E (demo mode, production build, database blanked) | 49 of 50 in each of three runs on the new code; 50 and 49 of 50 on the original code. The failures are two intermittent tests that also fail on the original code. Details in `IMPLEMENTATION_REPORT.md` |
