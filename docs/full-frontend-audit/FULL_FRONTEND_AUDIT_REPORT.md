# Full frontend, UI/UX and performance audit — `main` @ `2af8684`

**Scope and rules.** Audit only. No application source, branch, dependency or production data was changed; nothing pushed or deployed; the owner's dev server (3000, Neon), the stale server (3126) and other processes were not touched. Test data: a disposable local PostgreSQL fixture with synthetic records; no real e-mail left the machine. Findings are in the other six reports in this folder; this is the summary.

## 1. What was tested, where
| Target | Purpose |
| --- | --- |
| `main` production build, port 3102, local fixture DB | the audited app |
| `baseline` (pre-integration) production build | regression comparison |
| `main` behind a 240 ms-RTT database proxy (3106) | models a local server talking to a remote Neon DB |
| `main` dev server (3105), local DB | dev-vs-prod comparison |
Tools: Playwright (desktop loopback, +150 ms, emulated mobile 390×844 touch 4× CPU 1.6 Mbps), the Claude-in-Chrome extension for real clicks/drags, injected timing probes, Postgres `log_statement=all`. **Not tested:** physical devices, a deployed environment, the owner's port-3000 server, React Profiler component timings, real e-mail, file upload.

## 2. Headline findings
1. **No regression.** `main` ≈ `baseline` in every profile (matrix A vs F, C vs G).
2. **Root cause of the slowness is data-layer round trips, not frontend rendering:** ≥ 3 sequential auth statements per request (DATA-01) and a whole-workspace write transaction with row-by-row upserts (DATA-02). On a remote DB: ~2 s per read, 12–18 s per write *(sim-remote)*; on loopback 6–14 ms and 56–96 ms.
3. **Every write triggers three invalidation waves** (DATA-03): 9 requests for one approve, 4 aborted.
4. **Clicks give no feedback until the route commits** (NAV-01) and non-Overview pages fetch their data only after hydration (NAV-02), so direct loads/refreshes take ~2× Overview's time on a remote DB.
5. **Optimistic updates work only for Customers and Services** (OPT-01); the calendar chip moves 4.5 s after the success toast on a slow DB.
6. The dev server is 4× heavier than production and, in the owner's setup, uses Neon (ENV-01).
7. UX defects are small: silent snap-back on conflicting calendar drops, search focus, no unsaved-changes prompt, raw JSON validation text, identical titles, inconsistent control sizes.

## 3. Healthy areas (confirmed)
Hover/focus/pointer-down prefetch is consumed by destinations; no leak (heap 8→13 MB, nodes and listeners flat over 60 navigations); no horizontal overflow; conflict protection correct; public enquiry wizard and double-submit guard pass on desktop and mobile; mobile LCP 1.3–1.6 s.

## 4. Confirmed vs suspected vs untested
- **Confirmed:** DATA-01…04, NAV-01…03, OPT-01, UX-01…07, ENV-01.
- **Suspected:** UX-08 (visual details not re-verified), root cause of UX-04's JSON text.
- **Untested:** see `FUNCTIONAL_TEST_MATRIX.md` (touch drag, uploads, global search results, account panel, reserve time, real devices, deployed behaviour).
- **Withdrawn:** mobile LCP 5 s; "inactive service stays public" (test artefact).

## 5. Measurement caveats
Loopback numbers say nothing about database cost; sim-remote numbers model one specific topology and will be far smaller on a same-region deployment, though the *number* of round trips (what the fixes reduce) is exact. Small sample counts (2–3). The in-page probe's "ready" requires a data marker and no skeleton. Data created during the audit: two public enquiries submitted on the local fixture by the owner (05:08 and 05:14), not real customers' data in any evidence file.

## 6. Deliverables
`PERFORMANCE_REGRESSION_REPORT.md`, `NAVIGATION_AND_DATA_FETCHING_REPORT.md` (the ten questions), `UI_UX_ISSUE_REGISTER.md`, `FUNCTIONAL_TEST_MATRIX.md`, `PERFORMANCE_BENCHMARK_MATRIX.md`, `MASTER_FIX_CHECKLIST.md`; evidence in `evidence/` (JSON/txt/screenshots, `static-query-map.md`, `physical-browser-observations.md`). No credentials or session tokens are stored in evidence (fixture login `owner@local.test` only appears in git-ignored scripts).
