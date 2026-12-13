# Data fetching and mutation performance audit

13 December 2026. Implemented in the existing application. Fictional-data verification uses a temporary PostgreSQL 19 cluster and the production Next.js build. The configured Neon database received only additive migration 004. Application deployment has not been performed.

## Findings

The reported six-second service creation was not reproduced as a six-second local API request. Inspection confirmed that production ServiceEditor used useWorkspace and commit, which fetched a complete workspace, cloned it, sent a complete replacement, ran shared workspace/scheduling reconciliation, and returned the entire snapshot. Latency therefore grew with unrelated history, serialization size and sequential database round trips. There was no optimistic row or background-save recovery flow. Customer editing had the same path.

Earlier work already introduced the persistent TanStack Query provider, owner-scoped keys, bounded lists, range-based calendar reads, scoped overview aggregates, debounced searches, pagination retention, route prefetching and notification freshness checks. This implementation builds on those mechanisms.

## Implemented architecture

- New /api/admin/records/[kind]/[id] endpoints read and mutate one service or customer. They require an active artist, enforce same-origin writes, validate bounded bodies with shared schemas, and return the authoritative record. Customer history uses indexed parent lookup, stable pagination and 25 rows per page. Inspiration photos and activity payloads are excluded from history lists.
- Service and customer production editors no longer fetch /api/workspace. Each read returns settings, the requested record and bounded related history. Fictional demo storage remains isolated.
- Mutations use client-generated record IDs and durable request UUIDs. studio.directory_mutations records the owner, request hash and successful result atomically. A retry reuses its original request ID. Reusing the ID with different content or another owner is rejected. Requests are protected by the same transaction-scoped advisory lock as legacy/scheduling writes. Compare-and-swap checks reject stale edits of the same record. Unrelated records are never replaced. Appointment snapshots remain intact.
- SQL groups revision, resource-version and idempotency-receipt updates in one statement. Image decoding/upload is skipped for ordinary text changes and runs before the transaction lock when required. Image failures roll back staged uploads. Directory transactions have five-second lock waits and ten-second statement limits. Browser mutation requests time out after thirty seconds and retain their retry key.
- TanStack Query inserts or updates pending rows, closes routine editors through client navigation, displays Saving..., reconciles confirmed records and rolls back only the affected record. A pending-mutation overlay preserves edits when background reads return stale snapshots. Success is shown only after the authoritative response. Delete rollback preserves unrelated records. Lists are refreshed after the last mutation for their resource settles.
- Failed drafts remain in session-scoped memory until tab closure or logout. Opening Add service/customer again recovers the latest failed draft. Retry uses the original idempotency key. Pending writes install a beforeunload prompt so refresh or closing the browser does not silently discard a request. This is an explicit interruption warning, not durable browser storage.
- Return routes and directory queries are prefetched when opening an editor. Lists reuse cached data. Mutations survive internal navigation under the persistent QueryClient.
- Logout clears private queries/mutations. Session generations prevent late mutation callbacks repopulating those caches after logout or account changes.
- Website publishing and business-profile changes that do not change the studio address/timezone use bounded configuration writes. Working hours, travel rules, timezone, studio-address changes and booking reservations retain authoritative scheduling validation and confirmation. Website content and portfolio previews already update locally while being edited, with publishing status awaiting server confirmation.

## Query and invalidation inventory

| Resource | Key family | Freshness | Write behaviour |
| --- | --- | --- | --- |
| Overview | admin / owner / dashboard | 30 seconds | Derived data refreshed through business-resource events |
| Calendar | admin / owner / calendar / range | 15–30 seconds | Reservations and reschedules await server transactions |
| Enquiries and bookings | admin / owner / kind / list / filters | 15–30 seconds | Existing authoritative commands, targeted resource invalidation |
| Customers | admin / owner / customers / list / filters | 60 seconds | Optimistic directory CRUD and durable replay |
| Services | admin / owner / services / list / filters | 5 minutes | Optimistic create/edit, active flag and image changes |
| Record details | admin / owner / kind / record / ID / history-page | 60 seconds, 15-minute retention | Record invalidation after successful mutation |
| Failed drafts | admin / owner / kind / draft / ID | Tab lifetime in memory | Cleared on success or logout |
| Availability/settings | admin / owner / settings / page | 5 minutes | Timing changes await server validation |
| Website | admin / owner / website / page | 5 minutes | Local editor preview and confirmed publication |
| Notifications | admin / owner / notifications and summary | 15–30 seconds | Existing reversible read-state updates |
| Public studio/availability | public / studio or availability / input | Catalogue 5 minutes, availability short-lived | Services and configuration events invalidate dependent queries |

Existing cross-tab business-resource messages refresh affected queries. Requests support AbortSignal cancellation. No new state-management library, dependency, paid service or Redis cache was introduced.

## Verification

42 unit/integration tests pass. These cover the existing scheduling engine, snapshots and Sydney daylight saving, plus new idempotency, owner mismatch, record conflict, duplicate-email checks, historical-customer deletion restrictions, configuration revisions and pending-row consistency under stale background reads. Lint, TypeScript and the production build pass.

The existing browser suite passed 29 checks. Its responsive-route check failed because it expected the former Artist sign-in heading. The assertion was updated to the approved Welcome back heading, and that check passed on rerun. The initial suite launch inherited Neon mode and was stopped before restarting explicitly in fictional demo mode.

The isolated authenticated production rehearsal verifies delayed service saves, inline pending rows before the server responds, failure rollback, draft recovery, retry, customer creation/removal, no full-workspace requests in those editors, duplicate request replay, conflicting edits and anonymous-read rejection. Final database lock-timeout recovery results are appended below.

## Measurement method

Legacy read-plus-save and scoped save run in the same production process against the same 1,000-booking fixture, five samples each, over loopback. New image upload is not included. Legacy includes its prerequisite workspace GET because that is required by the old editor workflow. Scoped editor reads happen separately and fetch only their bounded context. Samples include the first resource request, with no claim that this equals a hosted serverless cold start.

A previous complete run measured a 249 ms median legacy flow versus 11 ms scoped save. Responses fell from about 609 KB to 342 bytes. Server-Timing distinguishes authorization from write processing, including body parsing, storage and serialization setup. The local authorization stage was roughly 2–4 ms, and ordinary scoped database writes were roughly 3–9 ms. These are stage durations, not individual SQL EXPLAIN results or a hosted-network profile.

Pending row appearance measured 267 ms before return-route prefetching, then 93 ms in a dedicated run and 154 ms while another browser suite ran concurrently. These include Playwright dispatch and route transition. Sub-100 ms rendering is therefore an observed result and an ongoing target, rather than a universal guarantee. Final samples are appended below.

## Remaining limits

- Hosted Vercel/Neon timings, image processing/upload timings, public-network p50/p95 and serverless cold starts have not been measured for this revision. Existing region analysis is in docs/performance. No infrastructure relocation was performed.
- Appointment detail/manual booking editors and scheduling-affecting configuration writes still use the legacy workspace adapter and full server-side validation. The entire legacy production workspace path has not been removed. Their bounded migration needs separate verification of both travel neighbours and dynamic customer/service selection. Normal dashboard/list/calendar navigation already uses bounded queries.
- Failed private drafts are intentionally kept in memory. Accepting the browser's pending-write interruption warning or closing the tab discards them. No private customer data is persisted to localStorage or IndexedDB in production. The server may have committed an interrupted request, so retries must reuse their original key.
- This pass verifies service/customer directory mutations and preserves authoritative scheduling changes. It does not claim every application mutation now uses an optimistic path or that every requested failure scenario has been exercised against live infrastructure.

## Modified files

- src/features/admin/directories.tsx, directory-query.ts, record-query.ts and record-mutation.ts
- src/features/admin/production-service-editor.tsx and production-customer-editor.tsx
- src/app/(dashboard)/admin/[...path]/page.tsx
- src/app/api/admin/records/[kind]/[id]/route.ts
- src/lib/studio/directory-records.ts and configuration.ts
- src/lib/backend/validation.ts
- src/lib/query-provider.tsx, private-session.ts and sign-out.ts
- src/features/auth/sign-in-form.tsx for session cache isolation
- database/migrations/004_directory_mutations.sql
- scripts/benchmark-navigation.mjs
- tests/database.test.ts, tests/optimistic-records.test.ts and tests/e2e/demo.spec.ts
- PERFORMANCE_AUDIT.md and docs/DEVELOPMENT_PROGRESS.md

## Final verified samples

| Measure | Legacy | Scoped |
| --- | --- | --- |
| Median service workflow | 350 ms | 11 ms |
| Median response size | 609,417 bytes | 342 bytes |

Final optimistic row visibility was 99 ms with an added 1,800 ms server delay. The UI displayed the pending record before the save response arrived. Duplicate submissions, concurrent edits, anonymous rejection, actual PostgreSQL lock timeout and recovery, customer create/delete, and failed-service rollback/retry all passed. Service/customer editor full-workspace requests were 0.

Raw service request samples in milliseconds were legacy [369, 263, 325, 350, 776] and scoped [18, 10, 11, 11, 10]. These five samples are diagnostic, not statistically reliable hosted p95 values.
