# Implementation report

Implements the three optimizations approved after [BASELINE_AUDIT.md](BASELINE_AUDIT.md) (unchanged). Raw measurements, scripts and logs are in [evidence/](evidence/). Verified results per checklist item: [CHECKLIST_STATUS.md](CHECKLIST_STATUS.md).

| Phase | Item | Status |
| --- | --- | --- |
| 1 | P1 Public JavaScript bundle | **Done and measured.** Public text pages ship 29% fewer JavaScript bytes, login 21% fewer. No measurable change to paint timing or blocking time |
| 2 | P1 Database connection lifecycle | **Done.** Reconnect penalty after 25 s idle removed on the production build; **production effect not yet measurable** (not deployed) |
| 3 | P1 Real-user Web Vitals (reporting) | **Done and verified on a production build.** |
| 4 | Mobile admin optimization | **Done, with a narrow result.** Enquiries first visit −26% on emulated mobile; Overview, Calendar and Bookings unchanged. See [MOBILE_OPTIMIZATION_REPORT.md](MOBILE_OPTIMIZATION_REPORT.md) |
| 5 | Web Vitals persistent storage in Neon | **Done and verified end to end on a disposable database (25 of 25 checks).** The migration has **not** been applied to production |
| 6 | Verify one unexplained live enquiry | **Done, read-only.** Not an e2e artifact; submitter identity unknown. The detailed write-up contains customer data and is kept outside the repository |

On hold as instructed: public page caching redesign, Vercel and Neon region migration. No Vercel or Neon setting was changed and the production database was only read (SELECT inside read-only transactions). Nothing has been deployed or committed.

## Method

- Same harnesses as the baseline: `scripts/benchmark-navigation.mjs` (admin, 1,000 historical bookings, loopback PostgreSQL 19), `evidence/public-vitals.mjs` (public routes, production build, cold cache; desktop and mobile with 4× CPU, 150 ms latency, 1.6 Mbps), and the Turbopack analyzer (`next experimental-analyze --output`) for module-level attribution via `evidence/analyze_client.py`.
- Every measurement used a production build served by a freshly started `next start` after the previous server was stopped.
- Public-page measurements read the live Neon database (read-only GETs). No enquiry was submitted.
- Git hygiene: no `reset`, `checkout`, `restore`, `stash` or broad formatting. Files carrying earlier uncommitted work (`shared.tsx`, `site.tsx`, `editorial-motion.tsx`, `repository.ts`, `layout.tsx`) were edited with targeted replacements; the earlier changes were re-checked present afterwards. `git stash list` is empty.

## Corrections to what I told you earlier

These do not alter `BASELINE_AUDIT.md`; they record where later evidence changed a conclusion.

1. **The "known E2E failures" were an environment mistake, not code failures.** The dev server on port 3000 runs in live Neon mode (login screen, real database). The suite is written for demo mode. Run there it failed 49 of 50, and the "13 of 14" failures I recorded for `enquiry-v2.spec.ts` during the audit came from the same cause. Against a production build in demo mode with every database and secret variable blanked, **all 50 tests pass** (twice: after Phase 1 and on the final build). No pre-existing failure could be reproduced in a valid environment.
2. **Audit F2's "form code on `/about`" was wrong.** Only `booking.tsx` imports `react-hook-form`; my keyword fingerprinting matched generic code. The date-picker finding stands.
3. **Audit F2's demo store and seed were not worth removing.** Module attribution puts them at about 8 KB raw of application code.
4. **Audit F3's +1.5 s was mostly distance, not a fixed cost.** See Phase 2.
5. **My first Phase 1 blocking-time figure (−36%) was wrong.** It came from a three-sample run. Nine-sample trials on identical code differ by about 35 ms, and the full comparison is mixed. I now claim only the byte reduction.

### Safety note: do not run e2e against the live-mode server

Public-form tests can submit real enquiries to the live database. After the mistaken run I checked the live database: **nothing was written during it.** The newest enquiry was investigated read-only (the write-up contains customer data and is kept outside the repository): it is **not** an e2e artifact (wrong event date, non-test contact, same contact as an enquiry the owner later handled by hand), and no E2E execution overlaps its timestamp. Who submitted it remains unknown.

---

## Phase 1: Public JavaScript bundle

### Root causes (analyzer module attribution of the baseline build, `/about`, raw bytes)

| Cost | Cause |
| --- | --- |
| `react-day-picker` 42.8 KB, `date-fns` 22.2 KB, calendar UI 9 KB | `components/shared.tsx` statically imported `ScheduleInput` for one branch of `Input`, while the public shell needed only `Loading`, `Duration` and `Media` |
| `sonner` 35.3 KB | `<Toaster>` mounted in the root layout; no public code calls `toast` |
| `motion-dom` 87.6 KB + `framer-motion` 29.4 KB | `BrandMarquee` (pure CSS) lived in `editorial-motion.tsx` and `GalleryImage` (no animation) in `editorial-interactions.tsx`; both files import the animation library |
| Same date picker on `/login` | `Input` imported from the same file, used only for email and password |

### Changes

| File | Change |
| --- | --- |
| `src/components/display.tsx` (new) | `Field`, `ErrorText`, `Loading`, `Duration`, `Media` moved unchanged, plus a small `TextInput` |
| `src/components/shared.tsx` | Those helpers removed and re-exported from `./display`, so every existing import still works; `Input` falls back to `TextInput` for non-date types. Earlier edits (`Badge`, `Confirm`) preserved |
| `src/features/public/site.tsx`, `editorial-preview.tsx`, `quote-review.tsx` | Import from `@/components/display`; the shell imports `GalleryImage` and `BrandMarquee` from their new files |
| `src/features/public/gallery-image.tsx`, `brand-marquee.tsx` (new) | Moved unchanged; `editorial-interactions.tsx` and `editorial-motion.tsx` re-export them |
| `src/app/layout.tsx`, `src/app/(dashboard)/admin/layout.tsx` | `<Toaster>` moved from the root layout to the admin layout (demo and production branches) |
| `src/app/(auth)/login/page.tsx`, `reset-password/page.tsx`, `src/features/auth/sign-in-form.tsx` | Import `TextInput` (aliased `Input`) from `display`; markup identical |

No dependency, schema, route, prefetch, query or mutation code was touched.

### Results

Client JavaScript by module (analyzer, raw bytes; `evidence/baseline-module-attribution.txt` vs `final-module-attribution.txt`, final build):

| Route | Baseline | Final | Change |
| --- | ---: | ---: | ---: |
| `/about`, `/contact`, `/services`, `/portfolio` | 1,034,951 | 776,535 | **−25.0%** |
| `/login` | 861,998 | 678,585 | **−21.3%** |
| `/` | 1,255,092 | 1,232,462 | −1.8% |
| `/book` | 1,230,972 | 1,207,199 | −1.9% |
| `/admin` | 1,773,375 | 1,785,799 | +0.7% (Toaster now loads here; plus the Phase 3 reporter) |

Transferred JavaScript in a real browser (`evidence/public-vitals.json` → `public-vitals-phase1.json` → `public-vitals-final.json`):

| Route | Baseline | After Phase 1 | Final (all phases) |
| --- | ---: | ---: | ---: |
| `/about`, `/contact`, `/services`, `/portfolio` | 295,642 | 204,132 (−31%) | **208,440 (−29%)** |
| `/` | 300,402 | 255,437 (−15%) | 259,745 (−14%) |
| `/book` | 357,997 | 348,831 (−3%) | 353,139 (−1%) |

The 4,308-byte difference between Phase 1 and final on every page is the Phase 3 reporter.

**Main-thread blocking (mobile emulation, TBT p50): no reliable improvement demonstrated.** Three-sample comparison, baseline → final, in ms: `/` 443 → 474, `/services` 475 → 424, `/portfolio` 403 → 465, `/about` 490 → 444, `/contact` 445 → 378, `/book` 866 → 980. Three routes are higher and three lower. Nine-sample trials on the final build gave `/about` 395 and 429 and `/contact` 385 and 424, which sit below those routes' three-sample baselines, but identical trials differ by about 35 ms and the baseline had only three samples, so I do not claim a gain. The earlier Phase 1 figure (−36%) was a lucky run. Less JavaScript should reduce blocking time in principle, but this harness cannot confirm it; a larger-sample A/B on a stable machine would be needed. On `/book` I cannot separate the Phase 3 reporter's cost from noise (866 baseline, 812 after Phase 1, 980 final, three samples each).

**Largest Contentful Paint did not improve measurably.** Desktop p50 stayed within 368–432 ms (baseline 380–432). Mobile differences range from −256 ms (`/portfolio`) to +56 ms (`/`), which is run-to-run variation. CLS stayed ≤ 0.002 everywhere. The reliable benefit is less JavaScript to download and parse, not faster paint.

### Admin regression check (`admin-desktop-1000rows.json` vs four later runs)

Repeat-navigation **medians moved by at most 3 ms** on all ten routes across four runs; zero full-workspace reads, zero failed API calls, heap 18–20 MB. Initial admin JavaScript 302,156 → 307,585 bytes (+1.8%).

The worst-of-five click time is noisier and was higher in the final runs than in Phase 1 for some routes (for example Overview 150 → 190–230 ms). An A/B on the same build with the reporter switched off via Do Not Track gave mean worst-click times of 82–99 ms (off) vs 94–110 ms (on): overlapping, and Overview's worst click is slow with the reporter off too (186–195 ms). I conclude this is measurement noise, not a regression. One caveat: I could not independently confirm the override took effect inside the benchmark's pages.

### Considered and not done

- Splitting the demo repository and seed from the production public shell: about 8 KB raw, would touch demo flows the e2e suite relies on.
- Reducing `/` and `/book` further: they legitimately need the animation library, `react-hook-form` and `zod`. That belongs to the approved-later P2 first-visit work.
- Framework chunks (`next`, 590 KB raw) are about three quarters of what remains on `/about` and are not application code.

### Rollback
Revert the listed files; the helper re-exports mean no other file needs to change.

---

## Phase 2: Database connection lifecycle

### Investigation

- Only `src/lib/backend/db.ts` creates pools: `sql()` (max 4) and `studioQueryDb()` (max 2, Drizzle adapter that changes codecs and must stay separate). Both use the **pooled** Neon endpoint (`-pooler` host, PgBouncer), which suits serverless. Public routes use one pool and admin routes the other, so sharing them would gain little and the code comment forbids it.
- `postgres` 4.3.0 defaults to no idle timeout; the project set `idle_timeout: 20`.
- Decomposition of a new connection from this workstation (RTT ≈ 240 ms, `evidence/db-decompose.json`): TCP 236–262 ms, SSL request 234–260 ms, TLS handshake 241–263 ms, then SCRAM authentication and the first query: **first query on a new pool 1,685–2,393 ms vs 236–261 ms for the next query**. That is about six round trips.
- Idle behaviour against the pooled endpoint (`evidence/db-idle-*.json`, `db-connection-probe.mjs`):

| Pool setting | After 25 s | After 60 s | After 100 s | After 120 s | After 150 s | After 330 s |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| `idle_timeout` 20 (before) | **1,694 ms** | **2,177 ms** | n/t | n/t | n/t | n/t |
| `idle_timeout` 120 (chosen) | 242 | 239 | 237 | n/t | 1,688 (pool timeout expired) | n/t |
| `idle_timeout` 300 (probe only) | 243 | 237 | n/t | 241 | n/t | 1,716 (pool timeout expired) |

No errors occurred at any point, so Neon's pooler did not drop idle connections within 120 s.

### Change

`src/lib/backend/db.ts`: both pools use `idle_timeout: IDLE_SECONDS` with `IDLE_SECONDS = 120` (was 20), with a comment recording the evidence and the condition for raising it. Nothing else changed: pool sizes, `prepare: false`, the pooled endpoint, `max_lifetime` (library default, randomised 30–60 minutes) and `connect_timeout` are untouched.

**Why 120 and not 300.** 120 s is inside the range I verified. Longer is plausible, but I did not verify 120–300 s, and sockets can die while a serverless instance is suspended; a write already sent on a dead socket cannot be retried safely. A longer value needs a probe against the deployment first.

### Results on the production build (`evidence/db-idle-final-build.txt`)

| Request after a pause | Before | After |
| --- | ---: | ---: |
| `/api/studio` after 25 s idle | 1,737 / 1,816 ms | **269 / 260 ms** |
| `/about` after 25 s idle | 1,722 / 1,791 ms | **263 / 280 ms** |
| `/api/studio` after 100 s idle | not measured | 263 ms |
| Warm requests | 248–281 ms | 243–289 ms (unchanged) |

### What this does not prove
- **Production effect is unmeasured.** These figures include 240 ms of workstation-to-Virginia distance per round trip. A same-region Vercel function pays roughly the same six round trips at ~1–2 ms each, so my estimate is ~10 ms per avoided reconnect, not 1.5 s. That is an estimate, not a measurement.
- **Neon compute suspend/resume** (a separate cold path) was not tested and this change does not address it.
- **Frozen-instance behaviour** on Vercel is untested. Verify after deployment by repeating `evidence/idle.mjs` against the deployment and watching for connection-closed errors in runtime logs.

### Rollback
Set `IDLE_SECONDS` back to 20.

---

## Phase 3: Real-user Web Vitals

### What it does
`useReportWebVitals` (built in, no dependency) collects LCP, CLS, INP, FCP and TTFB in the browser, batches them, and sends one beacon to a new `POST /api/vitals` when the page is hidden or about 10 s after metrics settle. The endpoint validates strictly. In this phase it wrote one structured log line per metric; **Phase 5 below replaced the log with database storage.**

Example record (Phase 3 log form, no longer emitted): `{"type":"web-vital","name":"LCP","value":1234.5,"rating":"good","route":"/about","nav":"navigate","device":"mobile","net":"4g","country":"LK","deployment":"abc1234"}`

### Privacy
| Collected | Never collected or read |
| --- | --- |
| metric name, value, rating | IP address, cookies, user or session identifiers |
| route **pattern** (`/quote/[token]`, `/admin/enquiries/[id]`) | full URL, query string, record ids, quote tokens |
| device class (viewport ≤ 768 px), coarse connection type | user agent, names, emails, any form content |
| two-letter country from Vercel's `x-vercel-ip-country` header (`XX` if absent or malformed) | |

Reporting is skipped in demo mode and when the browser sends Do Not Track or Global Privacy Control. Unit tests assert that secret tokens and ids can never appear in a reported route, and that unknown fields are rejected.

### Files
| File | Role |
| --- | --- |
| `src/lib/web-vitals-route.ts` (new) | Browser-safe route normalisation, no imports |
| `src/lib/web-vitals.ts` (new) | Server-side `zod` schema and log records; kept separate so validation code stays out of the browser bundle |
| `src/components/web-vitals.tsx` (new) | Browser reporter |
| `src/app/api/vitals/route.ts` (new) | Endpoint: demo-mode 404, same-origin check, 4 KB body cap, strict schema, per-instance cap of 300 requests per minute, `204` response |
| `src/app/layout.tsx` | Mounts `<WebVitals />` inside the query provider |
| `tests/web-vitals.test.ts` (new) | 5 tests: route normalisation, validation, logged shape, country handling |

### Verification on a production build (live mode, origin pinned to the test port)
- Six page views (`/`, `/about`, `/book`, `/quote/SECRETTOKEN123abc`, `/login`, an admin deep link) produced six beacons and 30 log lines covering all five metrics. Routes logged: `/`, `/about`, `/book`, `/quote/[token]`, `/login`. **The string `SECRETTOKEN123` never appears in the log.**
- Do Not Track and Global Privacy Control contexts sent **zero** beacons.
- Endpoint responses: valid 204; missing or foreign `Origin` 403; extra field 422; raw token as route 422; wrong content type 415; body over 4 KB 413; `GET` 405.
- Cost: +4,308 bytes of encoded JavaScript per page (+2.1% on a text page) and one beacon request per page view. No measurable admin navigation effect (Phase 1 A/B above).

### A mistake caught by measurement
My first version put the browser's route helpers in the same file as the `zod` schema, which added about 35 KB of JavaScript to every page (public text pages went from 204 KB to 240 KB). The post-build measurement caught it; splitting the files fixed it.

### Limits you should know before relying on it
1. **Storage:** resolved by Phase 5. There is still no dashboard UI by design; use the report script.
2. **`APP_ORIGIN` must exactly equal the site's origin.** If the live site is reachable on more than one hostname (for example `www` and apex), beacons from the non-matching one will return 403 and silently drop. Check after deployment.
3. **Country comes only from Vercel's edge header**, so it is `XX` locally.
4. The in-memory rate cap is per server instance, best-effort, to bound log volume.

### Rollback
Remove `<WebVitals />` from `src/app/layout.tsx` (the other files then become unused).

---

## Phase 4: Mobile admin optimization

Full write-up with all numbers: [MOBILE_OPTIMIZATION_REPORT.md](MOBILE_OPTIMIZATION_REPORT.md). Summary:

- **Cause found for Enquiries first-visit weight:** the data table used TanStack Table's `useLegacyTable` bridge, which registers every feature (`table-core` was 102 KB raw, 52% of the route's own code). Migrated to the native `useTable` with only core, sorting and pagination registered.
- **Result:** Enquiries first visit on emulated mobile **1,506 → 1,116 ms (−26%)**, 17.7 KB less JavaScript; Customers first visit −12%. Desktop unchanged.
- **No measurable change** to Overview, Calendar or Bookings repeat visits. A deferral of the Overview chart was implemented, tested, **refuted** (the chart is inside the viewport on real phone sizes) and reverted.
- Files: `src/features/admin/data-table.tsx`, `src/features/admin/appointment-list.tsx` (columns now built once). No dependency added.
- Rollback: restore the legacy hook in `data-table.tsx` and inline the columns; both are small, self-contained edits.

## Phase 5: Web Vitals persistent storage (Neon)

### Design
| Requirement | How it is met |
| --- | --- |
| Dedicated table, separate from business records | `telemetry.web_vitals_events` in its own `telemetry` schema (migration `database/migrations/008_web_vitals_events.sql`); no reference to any business table; row-level security enabled and public access revoked like the other private tables |
| Fields | Exactly: metric, value, route pattern, country code, device class, `recorded_at`, plus a surrogate `id`. **Nothing else is stored** (no rating, connection type, navigation type, deployment id, IP, cookie, user or customer id, URL, user agent) |
| Validation | Strict schema at the endpoint (unknown fields rejected, routes must already be normalised patterns, value bounded) **and** table constraints: metric in the five names, value 0–600,000, country `^[A-Z]{2}$`, device in two values |
| Rate limiting | Per-instance cap of 120 beacons per minute, at most 20 metrics and 4 KB per beacon. **There is deliberately no per-visitor limit**: that would require reading the client's IP address. The existing project limiter was not reused because it shares one bucket across all visitors unless an IP header is configured, and its fallback writes a database row per request |
| Batching | One multi-row `INSERT` per beacon, on the existing connection pool (no new pool or connection) |
| Telemetry failure never breaks the site | The response (204) is sent first and storage runs afterwards, never throwing; after a failure it pauses for 60 s then retries |
| 30-day retention | The writer deletes rows older than 30 days (batches of 5,000) at most once an hour per server instance |
| Bounded size | The same pass trims the table to the newest **500,000** rows, so storage is capped even under abuse |
| Indexes | `(recorded_at)` for retention and windows; `(metric, route, device, country, recorded_at)` for reports |
| p75 / p95 reporting | `pnpm vitals:report` (`scripts/web-vitals-report.mjs`) prints p75, p95 and a web.dev grade by country, by route and by device, with `--days`, `--metric`, `--group` and `--min` options; the same queries as plain SQL are in `database/reports/web_vitals_percentiles.sql` |
| Do Not Track / Global Privacy Control | Unchanged from Phase 3: the browser sends nothing |
| No new dependency, no dashboard | None added |

### Verification (disposable PostgreSQL cluster; never the real database)
`evidence/vitals-storage-e2e.mjs` boots a throwaway cluster, applies every migration with the project's own runner, runs the production build against it and drives real browsers. **25 of 25 checks pass** (`evidence/vitals-storage-e2e-output.txt`):

- Migrations 001 to 008 apply on an empty database and are idempotent on re-run; the table has exactly the agreed columns; the three indexes exist; row-level security is on; the constraints reject a bad metric, a negative value, a lowercase country and an unknown device.
- A valid beacon returns 204; a five-metric beacon becomes five rows from **one statement** (shared transaction id).
- Rejected beacons (foreign origin, unknown field, a raw quote token as route, unknown metric) write nothing; a malformed country header is stored as `XX`.
- Real browsers produce beacons; Do Not Track and Global Privacy Control produce none; stored routes are patterns only (`/`, `/about`, `/book`, `/login`, `/quote/[token]`); a secret token in the URL appears nowhere in the table.
- Retention removed rows aged 31, 40 and 90 days and kept two aged 29 days.
- With the telemetry table missing (as in a deploy before the migration): beacon still 204 in 7 ms, pages still 200, one warning logged with no data, writes pause for a minute, then recover automatically.
- With the database stopped entirely: beacon still 204 in 29 ms.
- At 500,050 rows the cap trimmed to exactly 500,000; the retention query uses the `recorded_at` index; the report script ran over 500,000 rows in 2.5 s and the plain-SQL report also ran.
- Unit tests: 4 new tests in `tests/vitals-store.test.ts` (single batched insert holding only the agreed columns, never throws and pauses after failure, hourly maintenance, row cap).

Two mistakes in my own test harness were found and fixed during this work (a test value that collided with a real browser measurement of exactly 8 ms, and an out-of-range seed value that the database constraint correctly rejected). Neither was an application defect.

### Production state (read-only check)
**Production has only migrations 001 to 004 applied.** Migrations 005 (quote links), 006 (calendar index), 007 (enquiry approval) and now 008 are pending there, although code that depends on 005 to 007 is already in the working tree. `pnpm db:migrate` applies every pending migration in order, so applying 008 means applying 005 to 007 as well. **I did not run it.** Deploying the code before the migration is safe for telemetry (it fails quietly and pauses) but 005 to 007 are needed by features that already exist in the code.

### Rollback
Remove `after(() => storeVitals(...))` in `src/app/api/vitals/route.ts` to stop writing; drop the schema with `drop schema telemetry cascade` if it was applied.

## Phase 6: One unexplained live enquiry

Read-only; the detailed write-up contains customer data and is deliberately not stored in this repository. **Not produced by any E2E run** (event date 9 days out vs 44 to 45 days in every test, non-test contact, shares a customer with an enquiry the owner handled manually, no E2E execution overlaps its timestamp). **Submitter identity: unknown.** No duplicates or test enquiries exist. The record was not touched.

---

## Test results

| Check | Result |
| --- | --- |
| TypeScript (`tsc --noEmit`) | Pass |
| ESLint, whole repository including evidence scripts | Pass, 0 errors, 0 warnings |
| Production build | Pass (`/api/vitals` listed) |
| Unit tests (`vitest`) | **73 of 73** pass in most full runs and **73 of 73 for each PGlite file run alone (12 of 12)**; see reliability note below |
| Storage end-to-end proof on a disposable database | **25 of 25** pass |
| E2E, demo mode, production build, database blanked | **Not stable: see below** |

### E2E: pre-existing intermittent failures (separated from regressions)

| Run | Code | Result | Not passing |
| --- | --- | --- | --- |
| After Phase 1 (earlier task) | previous | 50 of 50 | none |
| Final build (earlier task) | previous | 50 of 50 | none |
| This task, run 1 | new | 49 of 50 | `calendar.spec.ts:194` |
| This task, run 2 | new | 49 of 50 | `enquiry-v2.spec.ts:3` |
| This task, run 3 | new | 49 of 50 | `enquiry-v2.spec.ts:3` |
| Original code, run 1 | original | 50 of 50 | none |
| Original code, run 2 | original | 49 of 50 | `enquiry-v2.spec.ts:3` |

Both failing tests are **timing-sensitive and also fail on the original code**:

- `calendar.spec.ts:194` (a click on a calendar event right after navigation can be lost; opens fine when given 1.5 s to settle). Run alone with a 20 s timeout: **fails 3 of 10 on the original code, 2 of 8 on the new code**: indistinguishable.
- `enquiry-v2.spec.ts:3` (the homepage scroll-catch gesture). Passes 8 of 8 alone and the whole file 3 of 3 on the new code; fails only inside the full parallel suite, **including on the original code (1 of 2 runs)**.

**Conclusion: I cannot honestly say the suite passes.** In this task's five full runs it was 49 of 50 four times and 50 of 50 once, with two known timing-sensitive tests. **No newly introduced regression was found**: each failing test also fails on the original code. They were more visible this session than earlier, when two full runs happened to pass; the machine was busier (see below). I did not edit either test or the application to hide them.

### Unit-test reliability
When the full unit suite runs in parallel, a worker occasionally crashes with a Node fatal error inside the PGlite-based files (`database.test.ts`, `neon-resources.test.ts`): in 4 of the 9 later full runs (counting the 4-worker runs), versus none in the ten or so runs earlier in the session. Each file passes **12 of 12** when run alone. The machine was at 19.5 GB committed of 24.1 GB, with other tools (including processes from another agent I did not start) running concurrently, so I attribute it to memory pressure from WebAssembly databases in many workers. None of my changes are imported by those tests. If it persists on a quieter machine it deserves a proper look.

### Other environment notes
- Leftover temporary PostgreSQL clusters from my own harnesses were found and removed. Other `postgres` and `node` processes belong to other tools and were left alone.
- Absolute timings in this phase include noise from that concurrent activity. Comparisons are A/B within the same session for that reason.

**What e2e does not cover:** it runs in demo mode (browser-local data), so live-mode journeys (sign-in, Neon-backed enquiries and bookings) are covered only by the admin benchmark's API and navigation checks.

## Open items and decisions for you
1. **Migrations:** production has 001 to 004 only. Decide when to run `pnpm db:migrate`, knowing it applies 005, 006, 007 and 008 together. Back up first.
2. **The unexplained live enquiry:** ask whoever uses that contact whether they submitted it; I did not touch it.
3. **Flaky tests:** decide whether to stabilise `calendar.spec.ts:194` and `enquiry-v2.spec.ts:3` (they fail on the original code too).
4. **Mobile:** the remaining Overview and Calendar cost needs a chart or vendored-calendar decision, and a real-device test (none was available).
5. **After deployment:** confirm `/api/vitals` returns 204 from the real hostname (`APP_ORIGIN` must match exactly), run `pnpm vitals:report` after a few days, and repeat the idle-connection probe against the deployment.
6. **Still on hold, as instructed:** public page caching redesign, Vercel and Neon region migration.
7. Nothing is committed. Review before committing; do not use `git add .` (the working tree contains a large amount of earlier uncommitted work).
