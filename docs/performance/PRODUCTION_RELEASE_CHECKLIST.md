# Production release checklist

- [ ] Review matched desktop and mobile navigation results against the 100 ms and 200 ms targets.
- [ ] Measure first visual feedback and eligible optimistic rendering at p95 on realistic input and network workloads.
- [ ] Verify Core Web Vitals in field telemetry and on a physical handset.
- [ ] Run comparable tests from Australia against an approved staging deployment. Confirm region alignment and quantify app-to-Neon and external provider latency.
- [ ] Verify live outbox delivery, authenticated access, private media and the documented backup and restore workflow in staging.
- [ ] Verify production observability for booking conflicts, timeouts and reconciliation. No duplicate confirmed bookings is a release gate.
- [ ] Recheck lint, TypeScript, production build, unit and database integration tests, and Playwright on the release commit.

Local production-build tests and profiling are tracked in the rendering and production performance reports. Hosted verification remains open.
