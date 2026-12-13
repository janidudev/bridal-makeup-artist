# Performance regression checks

The benchmark runs a production Next.js build in Chromium with a temporary loopback PostgreSQL cluster and fictional records. It generates a random local password and blanks provider credentials in the app process. Install PostgreSQL command-line tools and the existing Playwright Chromium browser before running it.

```powershell
$env:BOOKING_MODE = 'demo'
pnpm build
$env:BRIDAL_BENCH_POSTGRES_BIN = 'C:/Program Files/PostgreSQL/19/bin'
$env:BRIDAL_BENCH_ROWS = '1000'
$env:BRIDAL_BENCH_SAMPLES = '6'
$env:BRIDAL_BENCH_ASSERT = '1'
$env:BRIDAL_BENCH_EXTENDED = '1'
node scripts/benchmark-navigation.mjs
```

Set `BRIDAL_BENCH_ROWS` to 100 or 10000 for the history growth check. Set `BRIDAL_BENCH_NETWORK` to `mobile` for a 390 px viewport, 4× CPU slowdown and 80 ms simulated latency. Supply `BRIDAL_BENCH_PORT` if port 3129 is in use. Run one benchmark at a time and avoid builds or tests during timed samples.

The assertions cover persistent navigation, authenticated bounded reads and zero full-workspace reads during standard sidebar visits. The extended run also exercises navigation history, calendar date changes, dialogs, customer search, booking filtering, enquiry submission, confirmation, creation and rescheduling. It reports timings without setting brittle pass/fail limits on wall-clock latency.

Sidebar navigation has two timing measurements. The Playwright measurement starts before input dispatch. The Chromium measurement starts when the document receives the click and ends on the frame after the destination content becomes visible. Use the same method and sample count on both builds.

Set `BRIDAL_BENCH_QUOTES_ONLY=1` and `BRIDAL_BENCH_SAMPLES=12` to measure quote drafts separately. This fixture delays any full-workspace request by 500 ms to expose an accidental wait in the save path. Set `BRIDAL_BENCH_ASSERT=1` to enforce zero full-workspace reads during a normal draft save, protect private reads, and verify duplicate share, acceptance and payment requests. It checks that a shared quote creates one durable email job and that none of these actions create a booking.

Set `BRIDAL_BENCH_PLANS_ONLY=1` and `BRIDAL_BENCH_ROWS=10000` to run PostgreSQL execution checks for authentication, historical JSON, calendar windows and booking-day counts. The harness applies repository migrations to its disposable cluster. Timings exclude browser paint and regional network latency.

Set `BRIDAL_BENCH_MUTATIONS_ONLY=1` and `BRIDAL_BENCH_RESCHEDULE_REPEAT=1` with twelve samples to measure committed reschedules. Assertion mode checks that moving one booking preserves the PostgreSQL row versions of a separate booking’s reservations.

Run `pnpm lint`, `pnpm typecheck`, `pnpm test` and `BRIDAL_E2E_BUILD=1 pnpm test:e2e` with demo mode selected for the existing browser workflow suite. On PowerShell, set `$env:BRIDAL_E2E_BUILD = '1'` before the browser command. The benchmark's database tests exercise real PostgreSQL. The unit and integration suite also uses PGlite fixtures for deterministic authentication and scheduling checks.

Use `BRIDAL_BENCH_INTENT_ONLY=1` for the authenticated enquiry open and private-note replay assertions. The test waits for the bounded detail response after focus on desktop or pointer-down on mobile, opens the editor, and fails if a second detail request or any full-workspace fetch appears. It also asserts anonymous rejection and note idempotency. Set `BRIDAL_BENCH_TRACE_PATH` to save a Playwright trace of the measured browser flow. For disabled speculation, rebuild with `NEXT_PUBLIC_DISABLE_PREDICTIVE_PREFETCH=1` and use the normal navigation suite.

## Rendering and delivery build comparisons

Use a regular production build for acceptance timing. Build the candidate with `STUDIO_RENDER_BUILD=1` to write to `.next-rendering` while preserving the default baseline build. Pass the same variable to the benchmark process when selecting that build. Set `BRIDAL_BENCH_CORE_ONLY=1` for Overview, Bookings and Calendar, `BRIDAL_BENCH_SAMPLES=100` for 100 warm repetitions after the first visit, and `BRIDAL_BENCH_ROWS` to 100, 1000 or 10000. Use the same Chrome version, fixture and throttling profile for every paired comparison. Store artifacts under `performance-results/` so Playwright's cleanup does not remove them.

For a diagnostic build, set `STUDIO_PROFILE_BUILD=1` and `NEXT_PUBLIC_STUDIO_RENDER_PROFILE=1`, then run `pnpm build --profile`. Use `BRIDAL_BENCH_CHROME_TRACE` for a Chromium trace and `node scripts/summarize-render-trace.mjs <trace>` to analyse overlapping main-thread spans. Use `BRIDAL_BENCH_CACHE_PROBE=1` to exercise isolated used and unused hovers. The profiler records render durations and commit timestamps. React scheduler phase durations are recorded separately if emitted by the profiling runtime.

Set `BRIDAL_BENCH_COLD_CORE=1` with `BRIDAL_BENCH_PLANS_ONLY=1` for direct-route cold contexts with the same authenticated fixture session. Cold LCP and CLS are lab observations. The concurrency intent fixture remains available to verify a single confirmed result for the same slot. The regression suite now covers live hold expiry without navigation and reused date, time and currency formatting.
