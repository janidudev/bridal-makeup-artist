# Repository inventory

Taken 14 December 2026, before any integration work. Read-only inspection of every worktree and branch. No file in any workspace was modified to produce this document.

## 1. Git state at the start

| Item | State |
| --- | --- |
| `main` | `9479985` (the verified performance subset, promoted earlier today). Local `origin/main` is still `348e934`; nothing has been pushed |
| Original workspace | `E:\2026-2027 Clients\Bridal Makeup artists\booking management system`, branch `main`, nothing staged, no stash, no merge or rebase in progress |
| Original workspace, uncommitted | 2 deleted, 90 modified, 45 untracked entries; **148 individual files** (untracked folders expanded) |
| `bridal-main-integration` | branch `perf/integrate-verified-optimizations` at `9479985`, clean. Running the local test build on port 3101 |
| `bridal-navigation-perf` | branch `perf/sidebar-navigation-phase-0-1` at `348e934`, **164 dirty entries**: a stale copy of the original's pre-midnight state plus the sidebar Phase 1 experiment and navigation measurement tooling |
| Branches | `main`, `perf/integrate-verified-optimizations`, `perf/sidebar-navigation-phase-0-1`, `origin/main` (local reference) |
| Other agents | A Codex process is running on the machine and a `next dev` server (port 3000, the original folder, connected to the live Neon database per `ACTIVE_APPLICATION_DIAGNOSTIC.md`). No file in the original changed in the 30 minutes before this inventory |

The original `main` working copy is the only place that holds the complete application as the owner last used it. The three worktrees are not independent versions: the navigation worktree is an older copy of the original, and the first integration worktree is a strict subset.

## 2. Classification of every outstanding change

Classes: **1** completed and verified, **2** completed but not fully verified, **3** in progress, **4** experimental or abandoned, **5** duplicate or obsolete, **6** unknown ownership or purpose. "Evidence" is what existed before this integration; the new verification is in `FINAL_APPLICATION_INTEGRATION_REPORT.md`.

### Already on `main`

| Area | Class | Evidence |
| --- | --- | --- |
| Public JavaScript bundle split, DB idle timeout, Web Vitals reporting, `/api/vitals`, Neon telemetry storage and migration `008`, `data-table` `useTable` migration, related tests and audit reports | 1 | `MAIN_MERGE_REPORT.md`; tsc, eslint, 55 unit tests, build, 35 e2e on the isolated subset |

### In the original workspace only

| Area | Main files | Class | Evidence and notes |
| --- | --- | --- | --- |
| Hero and gallery photography | `public/images/bridal/hero/hero-1.webp`, `hero-2.webp`, 12 files in `gallery/`, `bridal-assets.json`, `editorial-home.tsx`; two old hero images deleted | 2 | Functionally exercised by the e2e suite. **Image sources and licences are not recorded for the two owner-supplied hero images** and the 28 stock photos are demonstration images (`ASSET_MANIFEST.md`: "confirm before launch"). No file references the old hero images, so their deletion is safe |
| Public homepage and enquiry redesign | `editorial.css`, `consultation.css`, `editorial-fonts.ts`, `editorial-motion.tsx`, `site.tsx`, `booking.tsx`, `embedded-enquiry.tsx`, `service-presentation.tsx`, `slot-query.ts`, `availability-calendar.tsx`, `tests/e2e/enquiry-v2.spec.ts` | 1 | `DEVELOPMENT_PROGRESS.md` ("Horizontal viewport redesign"); e2e suite |
| Enquiry management, quotations, email | `enquiry-management.tsx`, `enquiry-action-plan.ts`, `lib/enquiry-actions.ts`, `quote-panel.tsx`, `lib/studio/quotes.ts`, `quote-commands.ts`, `quote-state.ts`, `email.ts`, `studio/email-template.tsx`, `delivery.ts`, quote API routes, `tests/quotes.test.ts`, `tests/email-template.test.ts`, migration `007` | 1 | Unit and database tests; documented in `DEVELOPMENT_PROGRESS.md`. Needs migration `007` before approval works against a real database |
| Appointment operations | `appointments.tsx` (split), `appointment-list.tsx`, `production-appointment.tsx`, `appointment-activity.tsx`, `lib/studio/appointment-detail.ts`, `appointment-notes.ts`, `appointment-writes.ts`, appointment API routes | 1 | Unit tests, e2e, benchmark harness |
| Calendar | `calendar*.tsx`, `week-at-a-glance.tsx`, `lib/schedule.ts`, `schedule-reads.ts`, schedule API route, migration `006`, `tests/e2e/calendar.spec.ts` | 1, with one flaky test | `calendar.spec.ts:194` is intermittent and also fails on pre-change builds (section 3) |
| Predictive prefetch and query layer | `prefetch.tsx`, `lib/prefetch-scheduler.ts`, `query-provider.tsx`, `server-state.tsx`, `record-mutation.ts`, `http-client.ts`, `queries.ts`, `tests/prefetch-scheduler.test.ts` | 1 | Unit test; 0-request repeat navigation measured in `BASELINE_AUDIT.md` |
| Rendering profile (opt-in) | `lib/rendering-profile.tsx`, `lib/query-profile.ts`, `scripts/summarize-render-trace.mjs` | 1 | Opt-in by environment variable; imported by production screens, so it must ship with them |
| Admin shell, settings, directories, overview, small UI tweaks | `shell.tsx`, `settings.tsx`, `directories.tsx`, `overview.tsx`, `dashboard-screen.tsx`, `global-search.tsx`, `production-notifications.tsx`, `button.tsx`, `dialog.tsx`, `globals.css`, `lib/model.ts`, `time.ts`, `use-now.ts`, `use-expired-holds.ts` | 1 | e2e, tsc, eslint |
| Operational scripts | `scripts/seed-services.mjs` (LKR catalogue; writes to whichever `DATABASE_URL` it is given; has `--dry-run`), `scripts/preview-email.mjs` | 2 | No automated test. Neither runs on install or build |
| Measurement tooling and config | `scripts/benchmark-navigation.mjs`, `next.config.ts`, `playwright.config.ts`, `eslint.config.mjs`, `tsconfig.json`, `.gitignore` (profile build directories, isolated e2e port) | 1 | Used to produce the audit evidence |
| Migrations `006`, `007` | see section 4 | 1 | |
| Engineering docs | `docs/performance/*` (15), `docs/SYSTEM_FEATURES.md`, `DEVELOPMENT_PROGRESS.md`, `ENQUIRY_ENGINE_V2.md`, `DEPLOYMENT_GUIDE.md`, `MASTER.md`, `DESIGN.md`, `README.md`, `ASSET_MANIFEST.md`, three sidebar audit reports | 1 | Documentation of the features above and of the audit |

### Not integrated

| Item | Where | Class | Reason |
| --- | --- | --- | --- |
| Sidebar Phase 1: `NavPending`, pending styles, `admin/loading.tsx` | `bridal-navigation-perf` | 3 | Decision pending on the roughly 300 ms content delay React adds after a loading skeleton (`NAVIGATION_PERFORMANCE_MATRIX.md`, `NAVIGATION_IMPLEMENTATION_REPORT.md` in that worktree) |
| Navigation measurement tooling and evidence (`nav-phases.mjs`, `nav-compare.mjs`, `evidence/navigation/*`) | `bridal-navigation-perf` | 4 | Experiment support; kept with its branch |
| `ENQUIRY_VERIFICATION_REPORT.md` | original, untracked | 6 | Contains data about a real customer enquiry; deliberately not in the repository |
| `ACTIVE_APPLICATION_DIAGNOSTIC.md` | original, untracked | 6 | Written by another tool; a point-in-time environment note naming ports and connections, already partly stale |
| Original-workspace copies of `IMPLEMENTATION_REPORT.md` and `CHECKLIST_STATUS.md` | original, modified | 5 | `main` already carries the sanitised versions without the enquiry reference code |
| `bridal-navigation-perf` copy of the original tree | worktree | 5 | Stale duplicate; kept until final verification, not deleted |
| `perf/integrate-verified-optimizations` | branch | 5 | Fully contained in `main`; kept |
| Old hero images `pearl-veil-portrait.webp`, `sunlit-veil-portrait.webp` | `main` only | 5 | Unreferenced anywhere (grep of `src`, `tests`, docs); removed by this integration |

## 3. Test reliability noted before integration

`calendar.spec.ts:194` (a click on a calendar event right after navigation can be lost) fails intermittently on the original code as well; `enquiry-v2.spec.ts:3` is timing-sensitive under parallel load; the two PGlite database test files can crash a worker under memory pressure when run in parallel. All three are described in `docs/performance-audit/IMPLEMENTATION_REPORT.md` and re-measured in the final report.

## 4. Migration ownership and dependencies

| Migration | Owner feature | In `main` | Needed by | If missing in a database |
| --- | --- | --- | --- | --- |
| 001 to 004 | Base schema, resources and delivery, owner auth and media, directory mutations | yes | everything | the application does not run |
| 005 `quote_links` | Quotation share links | yes (since `348e934`) | quotation links, customer quote page | quote sharing fails |
| 006 `appointments_active_booking_day` index | Calendar booking-day reads | no (original only) | performance only | calendar reads are slower; nothing fails |
| 007 enquiry status check | Enquiry approval workflow (adds `Approved`) | no (original only) | **approving an enquiry** | the status constraint rejects `Approved`; approval returns an error |
| 008 `telemetry.web_vitals_events` | Web Vitals storage | yes | Web Vitals storage only | beacons are accepted, storage fails quietly and pauses for a minute |

Production has 001 to 004 applied (read-only check recorded in `IMPLEMENTATION_REPORT.md`; not rechecked). `pnpm db:migrate` applies every pending file in order, so a first run would apply 005 to 008 together. Nothing here runs it. 007 has no `begin`/`commit` wrapper; the runner already wraps each file in a transaction.

## 5. Findings that need a decision

1. Image licences and sources for the hero and stock photography are unconfirmed.
2. `seed-services.mjs` would insert a catalogue into any database whose URL is in `.env`; it is a user-initiated script, not part of any build.
3. The development server on port 3000 uses the live Neon database. Do not start further tooling in the original folder without checking which database its `.env` points to.
