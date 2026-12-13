# Final application integration report

Date: 14 December 2026 · Inventory: [REPOSITORY_INVENTORY.md](REPOSITORY_INVENTORY.md) · Earlier: [../performance-audit/MAIN_MERGE_REPORT.md](../performance-audit/MAIN_MERGE_REPORT.md)

**Nothing was pushed or deployed. No migration was run. Production Neon was never contacted.** All testing used the production build, demo mode, or a disposable local PostgreSQL cluster on loopback with synthetic data.

## 1. Final `main` commit

`main` was `9479985`. The integration branch `integration/finalize-complete-application` adds four commits on top of it:

| Commit | Content |
| --- | --- |
| `4165262` | Updated hero photography, gallery, public redesign and enquiry experience (33 files) |
| `f94901c` | Enquiry management, quotations, appointment operations, calendar, predictive prefetch, migrations 006 and 007 (79 files) |
| `af265ca` | Measurement tooling, isolated test config, operational scripts (10 files) |
| docs commit | This report, the inventory, evidence and engineering documentation (22 files plus `docs/final-integration/`). Its hash is the tip of `main`; a file cannot hold the hash of its own commit, so read it with `git log -1 main` or from the hand-over message |

Code in the tip is identical to what was verified below; the documentation commit changes no code.

## 2. How the integration was done

The working tree of the original workspace was one coherent body of completed, documented and previously tested work (see the inventory), not a set of unrelated experiments. Instead of re-isolating 148 files hunk by hunk, a **snapshot of the whole working tree minus explicit exclusions** was copied into a fresh worktree based on `main` and then **verified as one unit**. Copy verified byte for byte (142 files copied, 2 deleted, 4 deliberately skipped; 0 mismatches), and again immediately before promotion (0 files changed in the original since the snapshot).

**Skipped on purpose:** `ENQUIRY_VERIFICATION_REPORT.md` (customer data), `ACTIVE_APPLICATION_DIAGNOSTIC.md` (another tool's point-in-time environment note), and the original's unsanitised copies of `IMPLEMENTATION_REPORT.md` and `CHECKLIST_STATUS.md` (`main` holds sanitised versions).

## 3. Completed features now on `main`

**Customer website:** updated hero photography (`hero-1.webp`, `hero-2.webp`), the 12-image service gallery, redesigned editorial homepage with responsive styling, unified homepage and `/book` enquiry wizard, service presentation and pricing, availability calendar, portfolio, about, contact, quotation review page.
**Management system:** Overview, Enquiries with the Manage-enquiry panel (approve, decline, cancel, quotation review, communication timeline), Bookings with detail and notes endpoints, Calendar and scheduling, Customers, Services, Availability, Website, Settings, Notifications, authentication and owner-only authorization, branded transactional email templates, quote links.
**Performance work:** public JavaScript split, DB idle timeout 120 s, Web Vitals reporter, `/api/vitals`, Neon telemetry storage and migration `008`, `useTable` data-table migration, predictive prefetch and query-cache reuse, opt-in rendering profile.
**Tooling:** navigation benchmark, isolated e2e port, profile builds, services seeding script (explicit `DATABASE_URL`, `--dry-run`).

## 4. Files and assets

122 code, asset and config files across the three feature commits (33 + 79 + 10), plus 22 documentation files and the new `docs/final-integration/` folder. Assets: `public/images/bridal/hero/hero-1.webp` (25 KB), `hero-2.webp` (136 KB), 12 files in `public/images/bridal/gallery/`; `pearl-veil-portrait.webp` and `sunlit-veil-portrait.webp` removed (a search of `src`, `tests` and docs found no reference to either). All 28 stock and 2 hero files are listed with sources in `ASSET_MANIFEST.md`.

## 5. Intentionally left unfinished (not on `main`)

- **Sidebar Phase 1** (`useLinkStatus` pending state and `admin/loading.tsx`): awaiting your decision on the roughly 300 ms content delay React adds after a loading skeleton. Lives only on `perf/sidebar-navigation-phase-0-1` in `bridal-navigation-perf`, with its measurement tooling and evidence.
- Public caching redesign, region migration, Overview chart replacement, Calendar vendored-component work: not started, per your instruction.
- The mobile appointment-list column memoisation is included (it is part of the appointment-list file). The earlier hero-only branch (`feat/hero-image-update`) was **not created**: your second instruction contained the hero images, so they went through this integration instead.

## 6. Remaining uncommitted work

After promotion the original workspace holds only: `ENQUIRY_VERIFICATION_REPORT.md` and `ACTIVE_APPLICATION_DIAGNOSTIC.md` (untracked, deliberately excluded), and old-text copies of `IMPLEMENTATION_REPORT.md` and `CHECKLIST_STATUS.md` (modified; `main` has the sanitised versions). Nothing else in it differs from `main`. `bridal-navigation-perf` still holds a stale copy of the pre-integration tree plus the Phase 1 experiment. No worktree or branch was deleted.

## 7. Database migration status

Verified against the real files and a throwaway cluster that applied **001 to 008 in order** without error. Nothing was applied anywhere else.

| Migration | Required for | Without it |
| --- | --- | --- |
| 005 quote links | quotation share links | quote sharing fails |
| 006 booking-day index | calendar read speed | slower, nothing fails |
| **007 enquiry status check** | **approving an enquiry** | the constraint rejects `Approved`; approval errors |
| 008 telemetry table | Web Vitals storage | storage fails quietly, pauses for a minute |

Production had 001 to 004 when last checked (not rechecked). `pnpm db:migrate` applies 005 to 008 together; **do not deploy this code to production before deciding to run it, because enquiry approval needs 007.** Take a backup first.

## 8. Static checks and unit tests (final tree)

| Check | Result |
| --- | --- |
| TypeScript `tsc --noEmit` | pass |
| ESLint, whole repository | pass, 0 errors, 0 warnings |
| Unit and database tests | **73 / 73** (14 files) with `--no-file-parallelism`. Running the two PGlite files in parallel can crash a worker under memory pressure (documented earlier); not a test failure |
| Production build | pass |
| Unused dependencies | none proven (only `prettier`, editor tooling, is not referenced by name); nothing removed |

## 9. E2E tests (demo mode, production build, port 3104, all database and secret variables blanked)

**49 of 50 pass.** The failure is `calendar.spec.ts:194` "booking details route reschedules and cancels, updating the calendar". Run alone five times it passed **1 of 5**. It is **pre-existing**: it failed 3 of 3 on the pre-change baseline build earlier today and is documented in `IMPLEMENTATION_REPORT.md`; the cause is a click on a calendar event right after navigation being lost. **Not fixed and not claimed as passing.** The other known timing-sensitive test (`enquiry-v2.spec.ts:3`) passed in this run.

## 10. Whole-application checks against a database-backed build (local fixture, port 3102): 58 / 58 pass

| Area | Checked |
| --- | --- |
| Hero | `hero-1.webp` and `hero-2.webp` are the images in the DOM on desktop (1440 px) and mobile (390 px); both URLs return 200 `image/webp` (25,274 B and 136,064 B); the old hero images are not used; no broken images; CLS 0.0000 on both. Screenshots: `evidence/before-*.png` (previous `main`) and `after-*.png` |
| Public pages | `/`, `/services`, `/portfolio`, `/about`, `/contact`, `/book` return 200 on desktop and mobile |
| Admin | wrong password refused; owner sign-in; Overview, Enquiries, Bookings, Calendar, Customers, Services, Availability, Website, Settings, Notifications render without errors; enquiry detail opens with the management panel (`evidence/admin-enquiry-detail.png`); booking detail and new-booking form open; calendar shows appointments (`evidence/admin-calendar.png`); sign-out returns to login and the session is refused afterwards |
| Console | no errors; the only 401 the browser saw was the deliberate wrong-password request |

**Not exercised by hand against the database-backed build:** drag and drop, empty-slot booking creation, booking approval and rejection, sending a quotation, and deposit or payment flows (no payment provider is configured and email credentials are blank). Where specs exist they run inside the Playwright suite in section 9 (demo mode); the live approve/decline path additionally needs migration 007, which the fixture has.

## 11. Security verification

| Check | Result |
| --- | --- |
| Anonymous access to 4 admin GET and 2 admin POST endpoints | all `401` |
| Signed-in user who is **not** the studio owner | redirected to `/login`; admin API `401` on both endpoints tried |
| Cross-origin beacon to `/api/vitals` | `403` |
| `/admin` caching | `Cache-Control: private, no-store` |
| `/.env` request | `404`; no server secret strings in `.next/static` (0 files matched) |
| Invalid enquiry payload / unknown quote token | `422` / `404`, no server error |
| Authorization model | single studio, owner-only checks on every admin route and API; admin query keys are scoped to the owner id |
| Rate limiting | present in code on auth, enquiry and quote endpoints; **its throttling behaviour was not exercised in this run** and has no dedicated automated test |

## 12. Performance (production build, 1,000 synthetic historical bookings, loopback database)

Final tree against the morning baseline in `docs/performance-audit/evidence/`. Mobile is Chromium emulation with 3 samples on a shared machine, so differences under about 40 ms are noise.

| Measure | Baseline | Final |
| --- | ---: | ---: |
| Public JS `/about` (encoded) | 296 KB | **204 KB** |
| Public JS `/`, `/book` | 300, 358 KB | 254, 345 KB |
| Enquiries first-visit extra JS, desktop / mobile | 180.8 / 189.1 KB | **163.1 / 171.4 KB** |
| Enquiries first visit, mobile | 1,561 ms | 1,091 ms |
| Repeat navigation requests (p50, all routes) | 0 | 0 |
| Desktop repeat p50, all routes | 52 to 84 ms | 52 to 80 ms |
| Mobile repeat p50 | Overview 352, Bookings 267, Calendar 272 ms | 369, 257, 309 ms (noise level, not claimed) |
| Admin initial JS | 302 KB | 308 KB (+1.8%, Toaster in admin layout and Web Vitals reporter) |
| Long tasks | 0 | 0 |
| Full-workspace reads on any route | 0 | 0 |

Web Vitals reporting and storage were verified on the earlier `main` subset (20 of 21 harness checks, unit tests, and beacons stored in the local fixture); on this final tree only the cross-origin refusal and the unit tests were re-run. The 500,000-row cap, report-script and database-down checks of the storage harness have **not** been reproduced since the original run (the harness's own connection fails after a 61 s wait, cause unknown).

## 13. Known issues and remaining risks

1. **Homepage headline breaks mid-word at 1280 to 1600 px** ("beautifull / y."): the hero text column is only 327 to 409 px wide for an 82 px headline and the CSS sets `overflow-wrap: anywhere`. It fits at 1920 px and on mobile. Present in your working-tree design; not changed, because this task preserves the design. Needs a design decision.
2. **Hero caption says "Stock editorial photography"** under the two owner-supplied hero images.
3. **Image sources and licences** for the two hero images are not recorded, and the 28 stock photographs are demonstration images; `ASSET_MANIFEST.md` itself says to confirm before launch.
4. `calendar.spec.ts:194` is flaky (section 9), so the e2e suite cannot be called green.
5. **Migration 007 is required before approval works on any real database**; deploying code first would break approval.
6. `seed-services.mjs` writes to whichever database `.env` points at. The development server on port 3000 is connected to the live Neon database (per another tool's note), so do not run it, or any benchmark, from the original folder without checking.
7. Live approve/decline, drag and drop, quotation sending, and deposits were not exercised by hand against the database-backed build (section 10).
8. Mobile timings are emulation, 3 samples, shared machine; no physical device was tested.
9. A Codex process was running on the machine throughout; no file in the original workspace changed during this work.
