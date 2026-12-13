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

Run `pnpm lint`, `pnpm typecheck`, `pnpm test` and `BRIDAL_E2E_BUILD=1 pnpm test:e2e` with demo mode selected for the existing browser workflow suite. On PowerShell, set `$env:BRIDAL_E2E_BUILD = '1'` before the browser command. The benchmark's database tests exercise real PostgreSQL. The unit and integration suite also uses PGlite fixtures for deterministic authentication and scheduling checks.
