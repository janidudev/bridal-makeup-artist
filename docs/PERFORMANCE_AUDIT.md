# Performance audit

**P2 · Verified · Partially addressed · Medium complexity.** Month previews naturally test more candidates than a day quote. The engine reuses the existing timetable and stops at four valid starts per day, or one to establish whether the same request could fit without reservations. The public client debounces changes and aborts obsolete requests. Verify month latency with a year of fictional appointments and a realistic mobile connection.

**P2 · Verified design limit · Medium complexity.** The anonymous quote handler loads a full workspace internally. Monthly responses are small, but underlying query cost can grow with historical data. Measure p50 and p95 quote duration, row counts and concurrent write waits in staging. If the read dominates, fetch a time-bounded scheduling projection while retaining adjacent appointments and travel settings needed for correctness.

The production build verifies bundling. Hosted latency, Core Web Vitals, costs and memory remain unmeasured. The overview chart is dynamically imported.
