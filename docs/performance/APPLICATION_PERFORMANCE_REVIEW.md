# Application performance review

The current application uses Next.js 16.5.1, React 19, strict TypeScript, TanStack Query 5, Postgres.js and Drizzle, Neon PostgreSQL, Upstash Redis and QStash, Better Auth, Resend, React Hook Form, Zod, ReUI and Motion. The architecture is one studio per deployment. This review builds on the earlier [baseline](PERFORMANCE_BASELINE.md) and [navigation results](PERFORMANCE_RESULTS.md).

## Scope and priorities

1. Establish a production-build reference with 1,000 fictional historical bookings. Exercise authenticated navigation, range and catalogue reads, and booking mutations.
2. Remove the measured full-workspace wait from quote mutations. Narrow the transaction for drafts, sharing, responses and payment recording. Retain the current schedule transaction for confirmation.
3. Check booking-day aggregation against 10,000 fictional bookings and add an index only if the execution plan demonstrates a benefit.
4. Reduce scheduling write amplification by preserving unchanged PostgreSQL reservation rows. Verify quote idempotency, the outbox and existing overlap safeguards. Report the remaining whole-workspace appointment editor and write path as a separate migration.

## Operation inventory

The inventory groups operations with the same route, server entry point and consistency requirements. The before and after timing tables below describe the sampled paths. Operations without a direct sample are listed as unmeasured.

| Module and operations                                                                       | Implementation and cache                                                                                                                                                                                    | Acknowledgement and failure behaviour                                                                                                                                                        |
| ------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Website and public catalogue                                                                | Public route hydration and `/api/studio`. `publicStudioQuery` shares current branding, services and published content. Public data excludes customer records and private travel settings.                   | Existing data can remain visible while refreshed. Publication comes from the committed studio configuration.                                                                                 |
| Public enquiry preview and submission                                                       | Local wizard state. `PUT /api/enquiry` uses debounced, abortable scoped availability queries. `POST /api/enquiry` validates current prices and availability under a transaction and persists by request ID. | Preview is informational. Enquiry receipt appears after persistence. Retry preserves form state and request ID.                                                                              |
| Public quote read and response                                                              | Scoped opaque-link lookup at `/api/quotes/[token]`. Quote state and public response are separate from the owner cache.                                                                                      | Response is acknowledged after validation and persistence. Old versions can be viewed but cannot be accepted. Failures leave the note available for retry.                                   |
| Sign-in, sign-out and password reset                                                        | `/api/auth/[operation]`, Better Auth session and owner validation. Authenticated query keys include owner identity.                                                                                         | Pending feedback, duplicate protection and private cache clearing. Booking pages continue to require an active owner session.                                                                |
| Dashboard                                                                                   | `/api/admin/schedule/dashboard`, scoped calendar window and server-side counts in `schedule-reads.ts`. Separate weekly count query.                                                                         | Uses bounded owner cache. Booked value is derived from booking amounts in the displayed period. Payment reporting remains distinct from booked value.                                        |
| Global search and navigation                                                                | Persistent Admin layout. Sidebar uses Next.js links and route or data prefetch. Search calls `/api/admin/search` after debounce.                                                                            | Bounded results. Errors do not erase records. First visit and cached visit have separate benchmark values.                                                                                   |
| Enquiry list, filters and pagination                                                        | `/api/admin/appointments/enquiries`, owner-scoped query options with prior page data preserved.                                                                                                             | Search, status and sorting operate on the server. No full workspace read for normal sidebar navigation.                                                                                      |
| Enquiry detail, edits and notes                                                             | Legacy editor in `appointments.tsx` reads and patches `/api/workspace` except for quotes. Includes start review, information requests, alternatives, replies, decline and private notes.                    | Existing revision conflict protection. Mutations are acknowledged after persistence. Scoped commands and provisional list edits remain follow-up work.                                       |
| Holds, release and conversion                                                               | Legacy appointment editor and transactional schedule validation. Hold expiry and working-hour rules enforced in scheduling.                                                                                 | Hold and confirmation are authoritative. A conflict leaves the existing schedule intact.                                                                                                     |
| Quote draft, share and payment                                                              | `/api/admin/quotes/[id]` with shared owner query options. Scoped reads and writes use the current enquiry, linked booking and business settings.                                                            | In-form edits and pending controls are immediate. Authoritative responses update the quote cache. Share creates the link and outbox job atomically. Payment shows success after persistence. |
| Quote confirmation                                                                          | Same owner route. Existing full schedule transaction, availability validation, status change and booking creation.                                                                                          | No optimistic confirmation. Replays return the existing booking. Scoped confirmation is deferred until a scheduling window migration can prove equivalent protection.                        |
| Booking list                                                                                | `/api/admin/appointments/bookings` uses bounded query options, server filters and pagination.                                                                                                               | Scoped status and dates. Cached data remains available during some filters and page transitions.                                                                                             |
| Booking detail, creation, editing, duplicate draft, reschedule, cancellation and completion | Appointment editor and legacy workspace route. A duplicate opens an unsaved draft. Persisted actions use the scheduling transaction.                                                                        | Authoritative write with overlap protection. Related aggregate and range caches are invalidated. Legacy payload and reservation rebuild remain the largest measured write path.              |
| Calendar reads, filters and preferences                                                     | `/api/admin/schedule/calendar` fetches a bounded month with padding. Adjacent month prefetch and range-aware cache keys are already present.                                                                | Cached windows remain available during navigation. Calendar display omits quote history. Stored preferences use the current configuration or workspace route.                                |
| Calendar create, block, move and resize                                                     | ReUI previews, booking drawer and schedule commands. Blocks, holds and preparation/travel segments feed overlap checks.                                                                                     | Preview is provisional until database commit. Rejected saves preserve the original appointment.                                                                                              |
| Customer and service CRUD                                                                   | `/api/admin/directory/[kind]` and `/api/admin/records/[kind]/[id]`. Scoped record mutations, optimistic cache overlays, version comparison and in-memory draft recovery.                                    | Success reconciles authoritative rows. Failed writes roll back their own pending rows. Reusing an operation ID makes retries idempotent. Historical pricing is preserved.                    |
| Availability, travel, settings and public website publishing                                | Scoped configuration reads and writes at `/api/admin/configuration/[page]`. Includes hours, blocks, travel, notifications, regional settings, portfolio management, policies and branding.                  | Forms retain drafts. Committed revisions are reconciled and published using targeted invalidation. Scheduling changes remain authoritative.                                                  |
| Notifications                                                                               | `/api/admin/notifications` returns bounded pages or unread count and resource revisions. Visible, online owner sessions poll the summary.                                                                   | Mark-as-read has optimistic display and rollback. Background revisions trigger targeted refresh.                                                                                             |
| Media                                                                                       | Portfolio, logo and service images use public rendering. Inspiration media uses access-controlled reads. Upload limits and media cleanup are server-side.                                                   | Storage latency is provider-dependent. No direct hosted timing in this run.                                                                                                                  |
| Email and recovery                                                                          | Transactional outbox, signed QStash dispatch, Resend delivery, verified delivery webhooks and a recovery route.                                                                                             | Job lease, retry with backoff, durable status, and provider idempotency. Hosted dispatch and recovery depend on provider configuration.                                                      |

## Review of performance techniques

|   # | Technique                    | Assessment and evidence                                                                                                                                                  |
| --: | ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
|   1 | Persistent shell             | Implemented. Admin layout persisted in the sidebar navigation benchmark.                                                                                                 |
|   2 | Route prefetch               | Implemented. Sidebar primes common views and uses Next.js navigation.                                                                                                    |
|   3 | Data prefetch                | Implemented for shell, common lists and nearby calendar ranges. Detail coverage is partial.                                                                              |
|   4 | Server and client boundaries | Public catalogue and dashboard have server hydration. Legacy detail editors still require browser workspace state.                                                       |
|   5 | State subscriptions          | Wizard stays local. Legacy workspace subscriptions remain broad. React commit profiles were not captured this run.                                                       |
|   6 | Route splitting              | Public and admin routes are split. Shared dynamic admin sections still load more editor code than individual routes would.                                               |
|   7 | Lazy components              | Enquiry wizard mounts near the viewport and charts and gallery interactions use local boundaries.                                                                        |
|   8 | Virtualisation               | Optional. Tables use bounded pages. Measure render cost before adding dependencies.                                                                                      |
|   9 | Deferred rendering           | ReUI uses frame-paced pointer previews. Further transitions need profiling evidence.                                                                                     |
|  10 | Bundle optimisation          | Benchmark records transferred route bytes. Production chunk and React profile budgets remain follow-up work.                                                             |
|  11 | TanStack Query coverage      | Partial. The legacy appointment editor remains the largest gap. Quote query options now match the existing owner-scoped pattern.                                         |
|  12 | Optimistic writes            | Customer, service and notification paths already use optimistic updates. Draft forms provide immediate pending feedback, while booking and payment remain authoritative. |
|  13 | Rollback                     | Record writes have guarded rollback and retained drafts. Broad concurrent legacy rollback or automatic merge is not implemented.                                         |
|  14 | Background revalidation      | Implemented for scoped queries and visible-tab revisions.                                                                                                                |
|  15 | Resource staleness           | Resource-specific settings exist, including short public availability staleness.                                                                                         |
|  16 | Query keys                   | Scoped keys exist for authenticated resources and calendar windows. The quote owner key now uses shared options.                                                         |
|  17 | Response reconciliation      | Quote and directory writes reconcile directly. The quote draft completes without a blocking workspace reload.                                                            |
|  18 | Deduplication and abort      | TanStack Query and abort signals cover scoped reads.                                                                                                                     |
|  19 | Parallel reads               | Dashboard and selected admin reads parallelise independent queries.                                                                                                      |
|  20 | Debounce                     | Search and public availability debounce input before requesting data.                                                                                                    |
|  21 | Co-location                  | Earlier Vercel probes observed `iad1`. The configured pooled Neon endpoint resolves to `us-east-1`. Sydney deployment work remains a separate infrastructure decision.   |
|  22 | Pooling                      | Reused Postgres.js clients use the configured pooler and keep the existing transaction-capable driver.                                                                   |
|  23 | Indexes                      | Bounded ranges, customer lookup, hold expiry and queue work already have indexes. Added the measured active-booking day index.                                           |
|  24 | Execution plans              | Native PostgreSQL comparison used `EXPLAIN (ANALYZE, BUFFERS)` on fictional data.                                                                                        |
|  25 | N+1 elimination              | Scoped reads use joins or batches. Legacy full-workspace writes can still process broad record sets.                                                                     |
|  26 | Round trips                  | Consolidated public quote link and record reads. Scoped quote writes avoid reloading the full workspace before and after ordinary actions.                               |
|  27 | Redis caching                | Redis serves rate limiting with a PostgreSQL fallback. No additional read caching was justified by the local results.                                                    |
|  28 | Pagination                   | Server-side bounded pages are in place. Keyset pagination is optional for deeper list browsing at larger workloads.                                                      |
|  29 | Payloads                     | Directory and calendar reads are bounded. Calendar no longer carries unused quote history. Legacy appointment editor still transfers the workspace.                      |
|  30 | Cold starts                  | Recorded first and warm workstation-to-Neon observations. Serverless invocation and Neon suspension effects were not isolated.                                           |
|  31 | Atomic outbox                | Already used for enquiry and booking events. Quote sharing retains its link and outbox transaction.                                                                      |
|  32 | Background jobs              | QStash and Resend paths exist. Drafts and payments now skip the unnecessary outbox dispatch pass.                                                                        |
|  33 | Idempotency                  | Request IDs and unique event keys protect retries. Regression checks exercise share, acceptance and payment.                                                             |
|  34 | Concurrent writes            | Legacy scheduling and scoped quote writes share the advisory lock. Scoped record edits use version comparison.                                                           |
|  35 | Overlap prevention           | PostgreSQL range exclusion remains the final guard. Calendar UI previews alone cannot reserve time.                                                                      |
|  36 | Calendar range cache         | Present with adjacent prefetch. Repeated calendar rendering still merits profiling even on cache hits.                                                                   |
|  37 | Dashboard aggregates         | Counts are calculated in SQL. Added a targeted weekly count index. A ledger-derived revenue aggregate and larger representative data remain separate work.               |
|  38 | Synchronisation              | Same-origin broadcast and owner polling refresh scoped caches. No new realtime service.                                                                                  |
|  39 | Observability                | Several routes emit Server-Timing. Lab measurements are available. Hosted traces, field vitals and correlation coverage remain incomplete.                               |
|  40 | Regression tests             | Extended the native PostgreSQL and Playwright benchmark with a no-workspace quote check and duplicate-action assertions.                                                 |

## Deployment observations

The current configured connection uses a Neon pooled endpoint in `us-east-1`. A read-only `select 1` from the local workstation took 2,913 ms on the first connection and had warm p50 240 ms and p95/p99 259 ms across 11 reused-connection samples. The first measurement includes connection establishment and may include compute wake-up. It does not identify the contribution of each component. Current Vercel function metrics could not be tied to a local linked project in this run. Earlier hosted measurements remain in the baseline.

The Australia deployment decision needs a staging comparison with matching application and database regions. Redis and QStash regions and current hosted p75 Core Web Vitals are unverified. No hosting, database region or paid settings were changed.

The production build, lint, strict TypeScript, 46 unit and integration tests, and 35 browser tests passed. The isolated PostgreSQL assertions also passed for private quote access, one email job after repeated sharing, repeat-safe acceptance and payments, and preservation of an unrelated booking’s reservation rows. Migration 006 was exercised on the fixture.

## References

- [Next.js App Router prefetching](https://nextjs.org/docs/app/guides/prefetching)
- [TanStack Query optimistic updates](https://tanstack.com/query/latest/docs/framework/react/guides/optimistic-updates)
- [Neon connection pooling](https://neon.com/docs/connect/connection-pooling)
- [PostgreSQL execution plans](https://www.postgresql.org/docs/current/using-explain.html)
- [QStash retries](https://upstash.com/docs/qstash/features/retry)
- [Resend idempotency keys](https://resend.com/docs/dashboard/emails/idempotency-keys)
- [Interaction to Next Paint](https://web.dev/articles/optimize-inp)

## Measured before and after

These are isolated production-build results in Chromium with fictional data and loopback PostgreSQL. The 1,000-booking runs used six read samples or twelve quote mutation samples. Nearest-rank p95 and p99 are the same in these small samples. Timing changes on unmodified paths describe run variation.

| Targeted operation                                      |  Before |  After | Reduction |
| ------------------------------------------------------- | ------: | -----: | --------: |
| Warm quote draft API p50                                |  169 ms |  14 ms |       92% |
| Warm quote draft API p95                                |  267 ms |  16 ms |       94% |
| Warm quote draft API p99                                |  267 ms |  16 ms |       94% |
| First quote draft API                                   |  225 ms |  54 ms |       76% |
| Draft editor release with 500 ms added to workspace GET |  880 ms | 159 ms |       82% |
| Committed reschedule API p50                            |  233 ms | 181 ms |       22% |
| Committed reschedule API p95                            |  258 ms | 236 ms |        9% |
| Committed reschedule API p99                            |  258 ms | 236 ms |        9% |
| Workspace GETs after draft save                         |       1 |      0 |      100% |
| 10,000-booking SQL day count p95/p99                    | 10.7 ms | 0.1 ms |       99% |

The quote API timings include the acknowledgement from a committed server transaction. The browser measurement includes rendering and uses one save per build. The quote check permits one scoped revalidation, since background polling can overlap a response. No full-workspace request is allowed during the normal draft save. The SQL comparison covers PostgreSQL execution only.

The repeated reschedule compares builds with and without reservation reconciliation using twelve sequential moves of the same fixture appointment. Legacy writes still send and validate the full workspace. The new transaction deletes changed or expired ranges, inserts missing ranges and preserves unchanged rows. The benchmark checked that an unrelated appointment kept the same PostgreSQL row versions throughout the moves.

The migrated booking-day query used an index scan on `appointments_active_booking_day` followed by a sorted aggregate. The captured warm plan visited six matching rows and five shared buffer blocks, with zero physical reads in that sample.

### Dashboard and calendar navigation

First visibility is measured by Playwright. Repeat samples use browser click to paint where supported. Times are milliseconds.

| Route         | First before | First after | Repeat p50 before | Repeat p50 after | Repeat p95 after | Repeat p99 after |
| ------------- | -----------: | ----------: | ----------------: | ---------------: | ---------------: | ---------------: |
| Enquiries     |          264 |         251 |              45.8 |             45.9 |             47.6 |             47.6 |
| Bookings      |          102 |          99 |                64 |             63.3 |             63.7 |             63.7 |
| Calendar      |          159 |         152 |              63.2 |             63.7 |              146 |              146 |
| Customers     |           82 |          81 |                46 |             45.4 |             46.2 |             46.2 |
| Services      |           58 |          59 |              46.2 |             45.4 |             46.2 |             46.2 |
| Availability  |           85 |          83 |              45.2 |             46.2 |             47.6 |             47.6 |
| Website       |           57 |          59 |              44.4 |             45.8 |             46.6 |             46.6 |
| Settings      |           59 |          59 |              45.1 |             46.5 |             46.7 |             46.7 |
| Notifications |           57 |          59 |              47.1 |             46.8 |             48.1 |             48.1 |
| Overview      |           83 |          84 |              54.2 |             50.6 |            177.3 |            177.3 |

The first authenticated dashboard document took 1,075 ms before and 813 ms after to show its content. TTFB was 741 ms and 549 ms. JavaScript transfer was 299,392 and 299,573 bytes, with 22 initial resources and zero observed long tasks in each run. These single observations cannot establish a cold-start percentile or attribute the difference to a bundle change. Before and after standard sidebar checks both reported zero full-workspace reads.

### HTTP reads and business writes

At 390 px with 4× CPU throttling, 80 ms simulated network latency and 200 KB/s download, the first authenticated dashboard showed content in 3,572 ms. Cached repeat median paint was 253 ms for Overview, 235 ms for Calendar and 275 ms for Bookings. Standard sidebar visits made zero full-workspace requests. These post-change observations use only two repeat samples per route. They identify slower paths to profile and cannot establish a field percentile.

| Read              | Before p50 ms | After p50 ms | After p95 ms | After p99 ms | Response bytes after |
| ----------------- | ------------: | -----------: | -----------: | -----------: | -------------------: |
| publicStudio      |           7.9 |         26.9 |         74.7 |         74.7 |                 3656 |
| shell             |            11 |         14.9 |         38.8 |         38.8 |                  179 |
| notifications     |          11.6 |         14.1 |         23.1 |         23.1 |                   32 |
| bookings          |          15.6 |         19.1 |         19.7 |         19.7 |                 7939 |
| customers         |          11.4 |         12.6 |         16.7 |         16.7 |                  211 |
| workspace         |          40.2 |         36.2 |         57.3 |         57.3 |               608421 |
| availability      |          30.3 |         19.8 |         26.4 |         26.4 |                 1200 |
| monthAvailability |          40.9 |           38 |         39.7 |         39.7 |                  785 |
| dashboard         |          12.5 |         12.1 |         17.3 |         17.3 |                 8743 |
| calendar          |          11.7 |         11.9 |         39.6 |         39.6 |                10269 |

Single transaction probes below include server acknowledgement. The other write operations in the inventory remain unmeasured individually.

| Write             | Before ms | After ms | HTTP after |
| ----------------- | --------: | -------: | ---------: |
| submitEnquiry     |        42 |       44 |        201 |
| confirmEnquiry    |       394 |      351 |        200 |
| createBooking     |       341 |      261 |        200 |
| rescheduleBooking |       265 |      199 |        200 |

| Browser interaction    | Before ms | After ms |
| ---------------------- | --------: | -------: |
| calendarNextPeriod     |        87 |       90 |
| calendarCachedPrevious |       278 |       76 |
| openCalendarDialog     |       339 |      110 |
| closeCalendarDialog    |        65 |       46 |
| customerSearchFeedback |        36 |       30 |
| customerSearchResults  |       424 |      294 |
| bookingFilter          |       155 |      202 |
| browserBack            |       180 |       92 |
| browserForward         |        29 |       38 |

The larger remaining costs are legacy booking and enquiry writes, some heavy route revisits and cold or cross-region requests. Repeat browser paint exceeded 100 ms at p95 for Calendar and Overview. The largest next steps are to scope appointment transactions to the affected records and neighbours, profile view rendering on slower devices, and match hosted geography before measuring the application again. The remaining optimistic-update work should prioritise reversible details such as internal notes, with confirmed scheduling and money changes still gated on the server.
