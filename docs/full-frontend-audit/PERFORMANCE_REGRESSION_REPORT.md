# Performance regression report

**Target:** production build of current `main` (`2af8684`) on port 3102, isolated local PostgreSQL fixture with synthetic data. Comparison build: the pre-integration `baseline` build (same fixture). The owner's dev server (port 3000, Neon) and the stale server on 3126 were not touched. All numbers: `PERFORMANCE_BENCHMARK_MATRIX.md` (generated from `evidence/perf/*.json`).

## 1. Verdict
1. **No code regression found.** `main` equals `baseline` within noise on desktop and emulated mobile: cold ready (A vs F) e.g. Enquiries 84 vs 111, Calendar 504 vs 391, Customers 97 vs 77 ms; mobile (C vs G) Enquiries 968 vs 1068, Calendar 1099 vs 1107 ms; direct load JS 338 KB both. A/B repeats (`ab-main-*`, `ab-baseline-*`) agree.
2. **Why it still feels slow:** (a) on a remote database each API call costs 7–10 sequential round trips (≈ 2 s at 240 ms RTT *(sim-remote)*); (b) writes take 12–18 s on that database; (c) the dev server serves 4× more JavaScript and, in the owner's setup, talks to Neon; (d) click feedback arrives only after the route commits.
3. **What is *not* the problem:** hover prefetch works (§4), no memory/listener leak (heap 8→13 MB, nodes and listeners flat over 6 rounds × 10 routes, `leak-check.txt`), mobile LCP 1.3–1.6 s (`lcp-home.txt`).

## 2. Conditions and limits
Loopback DB (A, B, C, F, G, H) removes database cost; sim-remote (D, E) adds 240 ms RTT with a TCP proxy between the same build and the local DB. Network shaping: Chromium CDP. Mobile: 390×844, touch, 4× CPU, 150 ms, 1.6 Mbps — emulation, **not a physical phone**. **Not measured:** deployed Vercel behaviour, real devices, the owner's port-3000 server, React Profiler component timings. Samples are 2–3 per cell (see matrix header); treat < 15 % differences as noise.

## 3. Where the time goes (cold click, sim-remote desktop, run D)
~1.8–2.3 s for every route: shell/data API ≈ 1.8–2.0 s (DATA-01) with nothing visible for the first ~2 s (NAV-01). On loopback the same click is 84–137 ms (Calendar 504).

| Request | statements | loopback p50 | sim-remote p50 |
| --- | ---: | ---: | ---: |
| `/api/admin/shell` | 4 | 7 ms | 1768 ms |
| dashboard | 5 | 11 | 2048 |
| calendar (36.8 KB) | – | 11 | 2046 |
| enquiries list | 4 | 8 | 2042 |
| enquiry detail | 5 | 14 | 2558 |
| configuration | – | 6 | ≈ 1780 |
| document `/admin` | 8 | – | TTFB 2070 |

## 4. Hover prefetch (questions 4 and 5)
- **Consumed by the destination:** with keyboard focus the scenario waits until prefetch finishes; cold ready then is 75 / 121 / 487 ms (Enquiries/Bookings/Calendar) on sim-remote vs 2100 / 2179 / 2265 ms without hover (matrix §2). Zero API bytes are requested after the click in hover-warmed runs.
- **Limit:** a hover shorter than the API time only starts the work. Sim-remote ready after hover 100/300/1000 ms: Enquiries 2117/1863/1204 ms. On a fast DB (loopback) 100 ms hover already gives 58 ms.
- **Staleness:** lists/details have `staleTime` 30 s, config 5 min, customers 60 s (static map). A hover followed by a click after > 30 s shows the cached data immediately and refetches (no skeleton). Staleness before navigation was *configured, not separately timed*.

## 5. Writes (question 1) – see `NAVIGATION_AND_DATA_FETCHING_REPORT.md` §2
Approve: 9 requests per click; local POST 56 ms, sim-remote POST 12.4 s. Reschedule sim-remote: Saving… at 53 ms, POST 18.3 s, chip moved 22.9 s.

## 6. Re-test script for the implementation phase
After each fix re-run on the fixture: `api-latency`, `stmt-count`, `invalidation-matrix`, `mutation-latency`, and the Playwright profiles (scripts in `node_modules/.cache/local-launch`, git-ignored; copy them into the repo's `scripts/` if the owner wants them kept). Targets are in `MASTER_FIX_CHECKLIST.md`.
