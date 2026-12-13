# Development progress

## Milestone 1 · Sales-ready demo

Built the shared workspace, public studio site and enquiry wizard, and the connected appointment, customer, service, availability, travel, website and notification tools. The browser demo uses fictional Sydney records, AUD and two generated bridal portraits. Artist and public routes share changes within a browser profile.

## Milestone 2 · Individual production system

Added Supabase SSR authentication, privileged workspace routes, restricted public responses, private media storage, rate limiting, transaction locking and reservation exclusion. The local PostgreSQL suite exercises the migration, permissions, persisted enquiry conversion and conflicting updates. Hosted Supabase credentials were unavailable. Live sign-in, account recovery, storage, backup restore and real concurrent-session checks remain deployment tasks. Customer email templates are available for a future delivery integration.

## UI migration

Reworked the shared navigation and header, added global search, and built the booking overview and status charts from existing records. Applied the mint and lime design system to administration, tables, calendar, forms, dialogs, authentication and the enquiry wizard. The portfolio remains configurable through the studio’s website editor.

Reviewed browser captures at 1440, 1280, 768 and 390 pixels. Corrected spacing between the search field and phone header icons. One development-server run confirmed an enquiry and timed out while waiting for the booking route. The same workflow passed in the production build. Verified lint, type checking, 11 unit and database tests, the production build and 8 browser tests.

## Typography refinement

Moved the interface to locally hosted Inter and centralised the shared type scale, control sizes, table rows and panel spacing. The artist’s name keeps its italic serif treatment. Reviewed dashboard, calendar, tables, details, forms and the public enquiry at 1920, 1440, 1280, 768 and 390 pixels at 100% zoom. Aligned the metric values when labels wrap and gave the phone chart controls space to wrap below the heading.

## ReUI calendar replacement

Replaced FullCalendar with a single Radix ReUI calendar based on the all views, custom chips and drag-to-book examples. Day, week, month and agenda share the booking repository and scheduling rules. Display preferences use the existing workspace settings. The timeline distinguishes service, travel, buffer, preparation, setup and packing, and checks selections against reservations even when the corresponding events are hidden. Booking and block actions use the existing editors and validation.

Verified the production build, lint, TypeScript, 15 unit and database tests, and 12 Playwright tests. Browser checks covered creating a booking from a dragged range, rejecting a return-travel conflict, rescheduling, cancellation, hold placement and release, opening booking details from travel segments, and keyboard dismissal. Reviewed the rendered calendar at 1920, 1440, 1280, 768 and 390 pixels at 100% zoom. Corrected Agenda ordering, the Month view’s current-day contrast and date headings, and the mobile date controls during review.

Week view marks daylight-saving transition dates with a link to the local Day view, which displays the full 23- or 25-hour timeline. Hosted Supabase verification remains pending from Milestone 2.

## Calendar layout and interactions

Refined Day, Week, Month and Agenda against the supplied screenshots. The timeline uses an 88 px hour scale in comfortable density, neutral working-hour grid lines and a current-day marker in the header. Month separates date navigation from empty-cell booking and exposes the complete day list through its overflow control. Agenda groups travel and preparation under appointments. Calendar entry reuses the booking editor in a responsive drawer, with its date, view and scroll retained after save.

Confirmed booking moves and resizes use ReUI previews and explicit confirmation. The scheduling engine checks travel and preparation and reuses unaffected phases while previewing, then recalculates from the current workspace at save time. Calendar preferences use the existing settings record. On a daylight-saving transition date, Week view directs scheduling edits to the local Day timeline.

Verified the production build, lint, type checking, 18 unit and database tests, and 20 Playwright tests. Browser checks included two simultaneous saves for one slot, a failed network request with successful retry, cross-day moves in Week and Month, resize limits, upward and downward selection, touch, cancellation, and Sydney’s spring clock change. The first visual checks found a clipped filter menu on short screens and crowded Month cells. The filter now scrolls independently, and Month protects its event rows with a minimum height and internal scrolling. Captured the four reference states and reviewed the updated calendar at 1920, 1440, 1280, 1024, 768, 390 and 360 px at 100% zoom. Hosted Supabase verification remains pending.

## Milestone 3 · Future expansion

Deferred.

## Application UX simplification

Consolidated the sidebar into Workspace and Business. Added status tabs to the Enquiries and Bookings lists, and redirected the standalone travel URL into Availability. Availability and Website each keep one draft across sections. Service configuration, regional settings and booking overrides use progressive disclosure.

The manual booking flow handles customer matching, computed ready-by start times and group quantities through the existing booking command. The calendar drawer has a visible footer and a scrollable form. Existing bookings retain their recorded details. Optional preparation and packing adjustments use the existing appointment JSON and the same reservation validation. No schema migration is required.

Reviewed the application in Chromium at 1440, 768 and 390 px. Checked that the redesigned drawer footer stays accessible as the form scrolls. The audit and workflow counts are recorded in UX_SIMPLIFICATION_PLAN.md.

Verified the production build, lint, TypeScript, 18 unit and database tests, and 22 Playwright tests. Updated test locators for the new labels and disclosures, then reran the full browser suite successfully.

## System audit and operational dashboard

- Inspected the booking workflow, availability engine, admin and public entry points, production repository, database safeguards and existing tests.
- Reordered the dashboard around today's schedule, weekly workload and enquiries requiring attention. Added date filters and known-price booking value.
- Added live month availability after services and location, retaining the exact date and time fields and the manual review path.
- Added regression coverage for preparation starting in the past, monthly date states, booked value and mobile availability selection.
- Documented findings and release gates in [Full system audit](FULL_SYSTEM_AUDIT.md).

### Verification and remaining work

- Lint and strict type checking passed. The production build succeeded. Vitest passed 21 checks, including the local database integration tests. Playwright passed 23 checks against the production build.
- Chromium checked 18 major routes and the public date-selection state at 1920, 1440, 1280, 1024, 768, 640 and 390 CSS pixels at normal zoom, plus at 1280 pixels with actual browser zoom set to 200%. The initial pass found public header overflow at 640 pixels and a clipped time row. The corrected pass reported zero document overflow and zero browser exceptions across 152 route and state checks.
- The initial test run found an ambiguous text locator in the mobile enquiry case. The test now verifies the saved activity paragraph. A newly added unit fixture also needed the existing address constant instead of a function call. Both passed on rerun.
- Production dependency audit reported no known vulnerabilities at the time of the run. Hosted Supabase permissions, competing writes, backup restoration, email delivery and assistive-technology testing remain release gates. See [Production readiness](PRODUCTION_READINESS_REPORT.md).
- The final visual polish kept appointment times on one line and added shapes to the availability markers. The dashboard, admin calendar and public timing step passed 21 follow-up layout checks across seven widths.

## Calendar presentation and pointer interaction

Refined Day, Week, Month and Agenda in the existing calendar. Added a validated open-slot hint, timed appointment actions, Agenda actions and period titles that agree with the displayed days. Pointer previews now process the latest input once per animation frame and validate the release position. Booking confirmation, conflict checks and data persistence continue through the existing booking command.

Lint, type checking, production build, 21 unit and database tests and 26 Playwright tests passed. Browser review covered all four views at six widths from 320 to 1920px. The new regression checks the 11:50 am travel start and 40-minute height against the grid and verifies that the hover hint disappears over reserved space.

A 60-frame local Chromium drag sample measured 16ms median and 21ms p95 before and after the change. With 180 additional fictional records, the after sample measured 16ms median and 23ms p95. The samples issued zero write requests during the gesture. These runs describe one local browser and workload. Clock-change dates use Day view for precise editing. Hosted concurrency, lower-powered devices and React commit timings remain unverified.

## Full application UI/UX follow-up

Improved calendar selection feedback and after-hours suggestions, mobile Week scrolling, working hours, admin lists, public navigation, metric wrapping and access to short calendar segments. Verified eight viewport sizes with 232 route visits. Lint, type checking, the production build, 22 unit and local database tests and 30 Playwright tests passed. Additional isolated runs covered customer and service edits, notification persistence, pagination and long record names. Hosted integrations and physical-device testing remain pending. [Implementation report and screenshot evidence](../FULL_APPLICATION_UI_UX_FIX_REPORT.md)

## Neon backend implementation

The subsequent provider migration replaces the original Auth and Storage decision. Neon now supports Better Auth owner sessions, Vercel Blob media and the Resend signing secret configuration. [Current deployment and recovery guide](backend/DEPLOYMENT_GUIDE.md)

- Recorded the local production-build browser baseline and reviewed Auth and Storage. Retained both Supabase integrations for the first Neon release. [Backend plan](backend/BACKEND_IMPLEMENTATION_PLAN.md) · [Baseline](backend/PERFORMANCE_PLAN.md)
- Added standalone PostgreSQL migrations, indexed lookups, bounded public scheduling reads and atomic enquiry persistence. The local PostgreSQL-compatible suite uses a disposable database.
- Added hydrated TanStack Query reads for the public website, the admin shell, the four admin lists and configuration. Added bounded workspace search and notification reads, visible-tab polling and read-status updates. The overview, calendar and remaining record editors continue to use the workspace adapter.
- Added Redis rate limiting with a database fallback, a transactional outbox, QStash job routes and Resend delivery and webhook handling. The local suite checks deduplication and recovery using provider test doubles. Hosted credentials, domain verification, backup restoration and live provider checks remain pending. [Deployment and recovery](backend/DEPLOYMENT_GUIDE.md)

## Navigation and backend performance

- Recorded production-build navigation, payload, browser and PostgreSQL measurements with fictional history. Collected live public probes from Sydney and Negombo. [Baseline](performance/PERFORMANCE_BASELINE.md)
- Added isolated Overview and Calendar routes, bounded reads, authenticated caching, sidebar prefetching and calendar period prefetching. Kept initial shell hydration and added full-document Overview hydration.
- Batched transactional appointment writes and fixed enquiry submission around existing appointments with projected activity. Retained authoritative scheduling validation and reservation constraints.
- Added a repeatable benchmark that checks shell persistence and authenticated range reads. The results document records the budgets reached and the remaining gaps. [Audit](performance/PERFORMANCE_AUDIT.md) · [Results](performance/PERFORMANCE_RESULTS.md) · [Regression checks](performance/PERFORMANCE_REGRESSION_TESTS.md)
- Lint, strict TypeScript, 25 unit and integration tests, 30 browser tests and the production build passed. The isolated PostgreSQL benchmark verified enquiry submission, confirmation, creation and rescheduling. Sidebar checks also passed at 100, 1,000 and 10,000 historical bookings and under mobile throttling.

## Authentication refinement, 13 December 2026

Added Manrope sign-in form, visibility control, immediate pending state, duplicate protection and inline errors. JSON authentication removes the form redirect response chain. Concurrent rate-limit/owner lookup preserves authorization before session creation. Sign-out cancels pending requests, displays progress and retains secure revocation/cache clearing. Persisted history restores revalidate protected pages. See AUTHENTICATION_OPTIMISATION.md for measured local results and limitations. Unit/integration checks passed 37 tests. Production build passed. Extended production browser verification passed, including delayed sign-in, one submission, logout failure/retry, protected-page rejection and browser history. Fixed the redirect race discovered during this test. Final warm sign-in API median 99 ms and logout API median 15 ms. Live deployment measurements and a matched before/after baseline remain pending.

## Bounded directory writes and background mutations, 13 December 2026

Implemented service/customer record queries and optimistic mutations, pending-row overlays, safe rollback, in-memory draft recovery, idempotent retries, row-level compare-and-swap and session-generation isolation. Editors fetch bounded context, with customer history pagination. Website publishing and non-scheduling profile updates have bounded transaction paths. Added and applied additive migration 004_directory_mutations.sql to the configured database.

Verified 42 unit/integration tests, lint, strict TypeScript and production build. Browser regression suite passed 29 checks, with the remaining responsive-route check passing after updating its stale sign-in-heading assertion. Authenticated PostgreSQL rehearsal passed delayed saves, duplicate submissions, conflicting writes, anonymous rejection, actual lock-timeout recovery, customer create/delete, and service rollback/draft recovery/retry. Final local service save median 11 ms, pending row visible at 99 ms with 1.8 seconds of artificial server latency. See root PERFORMANCE_AUDIT.md for exact baseline comparison and limits.

Scheduling-affecting writes remain server-confirmed, and appointment detail/editor migration away from the workspace adapter remains incomplete. Hosted latency, real media-processing latency and exhaustive live-infrastructure failure testing remain unverified. No deployment performed.

## Bridal Studio V2 public website

Implemented the 12-section editorial landing page, 30 licensed stock photographs, a keyboard-accessible portfolio, services and mobile navigation, reduced-motion alternatives and the shared embedded enquiry. Preserved the standalone booking route. Checked the demo at four viewport widths and recorded desktop and mobile interactions. Rehearsed authoritative availability and persisted enquiries in a disposable PostgreSQL production-mode run. See PUBLIC_WEBSITE_REVIEW.md and ASSET_MANIFEST.md for performance results, remaining live checks and photography provenance.

## Customer enquiry consultation

Unified the landing-page and standalone enquiry into an event-first four-step wizard with an editable review and a persisted receipt. Added preliminary calendar availability, separate trial selection, location review, and delivery verification against the transactional outbox. Recorded both viewport journeys and tested responsiveness across seven widths. See ENQUIRY_ENGINE_V2.md for scheduling behaviour and verification.

## Application-wide performance follow-up

Audited public and owner workflows, measured production-built navigation and remote database connection timing, and replaced ordinary quotation writes with a scoped transaction. Booking confirmation retains the schedule lock and PostgreSQL overlap constraint. Added an index for active-booking day counts after a fictional 10,000-booking plan comparison, and added quote performance and idempotency assertions to the benchmark. The legacy appointment editor still uses the workspace adapter. [Application performance review](performance/APPLICATION_PERFORMANCE_REVIEW.md)

## Predictive prefetch and appointment operations

Admin links now warm their destination and matching TanStack Query key after 65 ms of mouse hover or immediately on keyboard focus or press. The shared queue limits speculative data reads to two, deduplicates matching requests, drops abandoned queued intent and skips work on hidden tabs, constrained connections and Save-Data. Set `NEXT_PUBLIC_DISABLE_PREDICTIVE_PREFETCH=1` at build time for comparisons. Calendar period controls warm the destination range, and desktop idle warming prepares the next month after the current range loads.

Enquiry and booking details use an authenticated, private, no-store endpoint with a single selected record, its customer, a bounded calendar window and a service catalogue. The new-booking customer picker searches up to 25 matches per request. Appointment editing, enquiry status and message actions, holds, confirmation, cancellation, completion and calendar drag or resize now send validated commands to the server. The scoped private-note command persists activity atomically without rebuilding reservations. Notification read feedback is derived from the pending action so rollback cannot overwrite newly fetched rows. Responsive directory and appointment tables mount one representation after hydration.

The scheduling write endpoint still uses the established full server-side scheduling transaction with its advisory lock and exclusion constraint. Calendar opening search returns a single range from bounded server reads. Calendar settings and block changes use the configuration API. The legacy workspace endpoint remains for compatibility and the benchmark baseline, pending a complete retirement audit. Regional testing requires approved staging endpoints and an Australian test runner. See [measured checks](performance/PERFORMANCE_TEST_RESULTS.md).

Verification passed against the production build in demo mode with 35 Playwright cases across desktop, tablet and mobile widths. The 48 unit and database cases cover bounded record reads, duplicate note and confirmation requests, conflicting bookings, calendar moves and opening lookup. Lint passed, and the production build completed its TypeScript check.

## Rendering optimisation and performance hardening

Profiled Overview, Bookings and Calendar using opt-in React boundaries, Chromium traces, cache-consumption probes, resource timings and heap checkpoints. Split list and drawer bundles, removed idle list and calendar updates, stabilised chart inputs, and reused bounded Intl formatters. Booking and quote transaction rules were preserved. The rendering reports record the test matrix and release blockers.

## Bridal email templates

Added branded React Email layouts with plain-text equivalents, appointment details and quote pricing from stored snapshots. Transactional booking and quote emails use the existing outbox. Newly shared quote links expire after 30 days. Resend reported delivery for all twelve fictional customer previews. Chromium rendered the previews at 390, 768 and 1440 pixels without horizontal overflow. Hosted queue processing and webhook verification remain staging checks. See the [deployment guide](backend/DEPLOYMENT_GUIDE.md).

## Enquiry management

Added the Manage enquiry panel with contextual actions, separate approval and cancellation, quotation review before sharing, unsaved-change protection and a communication timeline. Approval, decline and cancellation queue customer email through the existing outbox. The appointment detail query displays recorded delivery states. The production schema change is in migration 007. Local database tests exercise transition conflicts and email deduplication.
