# Main merge report

Date: 14 December 2026 · **Status: the approved changes are committed on a ready branch. `main` has NOT been updated** because merging would collide with uncommitted work in the original workspace (section 4). Nothing was pushed, deployed or applied to any database.

| Item | Value |
| --- | --- |
| Integration branch | `perf/integrate-verified-optimizations` in worktree `E:\2026-2027 Clients\Bridal Makeup artists\bridal-main-integration` |
| Base | `348e934` (current tip of `main`, unchanged) |
| Feature commit | `4a3e427` `perf: integrate verified application optimizations` (79 files) |
| Report commit | the commit that adds this file, on the same branch |
| Original workspace | still on `main` at `348e934`, still 154 uncommitted entries, nothing staged, no file touched |

## 1. Where the approved work actually lived

Your brief assumed the source was `perf/sidebar-navigation-phase-0-1`. It is not a usable source:

- That worktree was seeded at about midnight. Afterwards the other task kept working in the **original** workspace (mobile table work, Web Vitals storage migration `008`, report updates). Those changes exist only in the original working tree.
- Nothing from the approved list is committed anywhere: `HEAD` (`348e934`) contains none of it.

So every approved change was extracted from the **original working tree** (read-only), not from the source branch. The source branch contributes nothing to this commit, which also keeps the sidebar Phase 1 changes out.

## 2. Features integrated (verified against source and reports)

| # | Feature | In the commit | Evidence |
| --- | --- | --- | --- |
| 1 | Public JavaScript bundle | `components/display.tsx` (new), `shared.tsx` (helper extraction hunks only), `gallery-image.tsx`, `brand-marquee.tsx`, `site.tsx` (3 import hunks), `editorial-motion.tsx`, `editorial-interactions.tsx`, `editorial-preview.tsx`, `quote-review.tsx`, `login`, `reset-password`, `sign-in-form.tsx`, `app/layout.tsx`, `admin/layout.tsx` (Toaster moved) | `IMPLEMENTATION_REPORT.md` Phase 1 |
| 2 | DB idle timeout 20 s → 120 s | `lib/backend/db.ts` | Phase 2 |
| 3 | Web Vitals reporting | `web-vitals-route.ts`, `web-vitals.ts`, `components/web-vitals.tsx`, `app/layout.tsx` mount | Phase 3 |
| 4 | Vitals API endpoint and Neon storage | `app/api/vitals/route.ts`, `lib/backend/vitals-store.ts`, migration `008_web_vitals_events.sql`, `database/reports/web_vitals_percentiles.sql`, `scripts/web-vitals-report.mjs`, `package.json` (`vitals:report` only) | Phase 5 |
| 5, 6 | Mobile Enquiries and Customers first-visit JS | `features/admin/data-table.tsx`: `useLegacyTable` → `useTable` with only the used features registered | Phase 4, `MOBILE_OPTIMIZATION_REPORT.md` |
| 7 | Tests | `tests/web-vitals.test.ts`, `tests/vitals-store.test.ts` | |
| 8 | Docs | checklist, `BASELINE_AUDIT`, `CHECKLIST_STATUS`, `IMPLEMENTATION_REPORT`, `MOBILE_OPTIMIZATION_REPORT`, `OPTIMIZATION_ROADMAP`, `evidence/` (46 files), this report | |
| 9 | Migration file | `008_web_vitals_events.sql` (file only) | |

### Important caveats on items 5 and 6 (partial)

- `appointment-list.tsx` is an untracked file from an earlier refactor of `appointments.tsx`, and `data-table.tsx` also carries an earlier, unrelated mobile-only rendering change. Neither can be isolated onto `HEAD` without importing that refactor.
- What I committed is **only the table-library migration**, re-applied by script to `HEAD`'s `data-table.tsx` (imports, `features`, `useTable`, `getAllCells`, `table.state`). The memoised appointment columns are **not** included. The migration is where the reported saving comes from (`table-core` 102 KB → 28 KB raw), but **the 26% / 12% timings in `MOBILE_OPTIMIZATION_REPORT.md` were measured on the full working tree, not on this subset, and were not re-measured.**
- `MOBILE_OPTIMIZATION_REPORT.md` and `IMPLEMENTATION_REPORT.md` therefore describe the appointment-list change that is not in the tree, and the links to the excluded `ENQUIRY_VERIFICATION_REPORT.md` (it concerns a real customer enquiry) were removed, together with the enquiry's reference code, from `IMPLEMENTATION_REPORT.md` and `CHECKLIST_STATUS.md`.

### How mixed files were isolated

Whole-file copies (new or fully approved files) were byte-copied from the original; mixed files were rebuilt on `HEAD` from selected hunks:

| File | Kept | Left out (unrelated) |
| --- | --- | --- |
| `site.tsx` | 3 import hunks | 8 (fonts, back-to-top link, etc.) |
| `editorial-motion.tsx` | 2 (BrandMarquee extraction) | 4 (reduced-motion edits) |
| `shared.tsx` | 6 (helper extraction) | 7 (Badge statuses, `Confirm` variant) |
| `package.json` | `vitals:report` | `services:seed` |
| `data-table.tsx` | migration only | mobile conditional rendering |

74 of the 79 committed files are byte-identical to the original's working copies; the five above differ because the original holds additional unrelated edits.

## 3. Excluded

Sidebar Phase 1 (`NavPending`, `studio.css` pending style, `admin/loading.tsx`) and the three sidebar audit reports and their evidence; the appointment-list column memoisation; public caching; calendar; overview chart; region migration. Also left out because they are not in your list: `ACTIVE_APPLICATION_DIAGNOSTIC.md`, `ENQUIRY_VERIFICATION_REPORT.md`, `docs/performance/*`, `docs/SYSTEM_FEATURES.md`, the predictive-prefetch and profiling layer (`prefetch.tsx`, `prefetch-scheduler.ts`, `query-profile.ts`, `rendering-profile.tsx`), measurement tooling config (`next.config.ts`, `.gitignore`, `eslint.config.mjs`, `tsconfig.json`, `playwright.config.ts`, `scripts/benchmark-navigation.mjs`), migrations `006` and `007`, and all other feature work (quotes, enquiry approval, booking wizard, email, calendar, etc.).

## 4. Why `main` was not updated

| Preflight | Result |
| --- | --- |
| `main` moved since base? | No (`348e934`) |
| Approved commit already committed? | No |
| Approved files that are dirty or untracked in the original workspace | **79 of 79** |
| Identical uncommitted copies in the original | 74 of 79 (the rest are the five mixed files) |
| Anything staged in the original | No |
| Verdict | A merge or fast-forward into `main` there would stop on "local changes would be overwritten", or on untracked files that would be overwritten. Per your rule, I did not attempt it, force it, stash, reset or clean. |

### Safest remaining procedure

Run in the original workspace when the other task is idle. Both options change only `main` and the index, never working files.

**Option A, keeps this exact commit hash:**
1. Confirm nothing is staged: `git diff --cached --quiet && echo ok`.
2. `git update-ref refs/heads/main 4a3e427 348e934` (fails if `main` has moved).
3. `git read-tree HEAD` (updates the index only).
After this, the 74 identical files become clean and tracked, and the five mixed files show only their unrelated remaining changes. **I have not executed this procedure**; it is standard plumbing but untested here.

**Option B, new hash, same tree:** `git diff 348e934 4a3e427 | git apply --cached` then `git commit -C 4a3e427`.

Then rerun the verification below on the result. The other task's uncommitted work stays as working-tree changes.

## 5. Verification (in the integration worktree, on the committed subset)

| Check | Result |
| --- | --- |
| `tsc --noEmit` | Pass (after `next typegen`, which a fresh checkout needs for `RouteContext`) |
| ESLint, whole repo | Pass, 0 errors, 0 warnings |
| Unit tests | **55 / 55** with `--no-file-parallelism`. A default parallel run crashed two PGlite workers (`database.test.ts`: exit code 2147483651) with 10 of 12 files passing: the known memory-pressure crash from `IMPLEMENTATION_REPORT.md`, not a failure of any assertion |
| Production build | Pass (`/api/vitals` listed) |
| E2E, demo mode, production build, all DB and secret variables blanked | **35 / 35 pass.** `HEAD`'s suite has 35 tests; the original working tree's extra 15 belong to unrelated work that is not in this commit. No flaky failure occurred in this run |
| Web Vitals storage proof (`evidence/vitals-storage-e2e.mjs`, disposable local PostgreSQL) | **20 of 21 checks pass, 1 fails, twice, and identically in the earlier worktree as a control.** Passing: schema and columns, indexes, row-level security, constraints, valid and invalid beacons, one-statement batching, DNT and GPC, route patterns only, no token leakage, retention, table-missing failure isolation, pause and recovery. **Failing: the harness's own connection closes (`CONNECTION_CLOSED`) at its `truncate` step after a 61 s wait, so the later checks (500,000-row cap, report script on 500k rows, database-stopped isolation) were not re-verified here.** The report's "25 of 25" was obtained earlier in the original tree and is not reproduced by me on this subset. Cause of the harness failure not found |

## 6. Remaining uncommitted state

Original workspace: unchanged, 154 entries (modified and untracked), including the 74 identical approved copies, the five mixed files, the other task's work, and the sidebar audit documents. The earlier seeded worktree `bridal-navigation-perf` (branch `perf/sidebar-navigation-phase-0-1`) still holds the uncommitted Phase 1 sidebar change and the navigation measurement tooling, awaiting your content-delay decision. Nothing in either worktree was deleted. The old audit reports and evidence are all still in place.

## 7. Database migration status

- `008_web_vitals_events.sql` is committed as a file. **Not executed.** `pnpm db:migrate` was not run; production Neon was not touched.
- Production has migrations 001 to 004 applied (per `IMPLEMENTATION_REPORT.md`, read-only check at that time; not rechecked). `pnpm db:migrate` applies all pending files in order, so it would apply `005` and `008` together from this branch. **Do not run it until you have decided to apply them.**
- This branch has `001` to `005` and `008`; `006` and `007` exist only in the original workspace. The runner records migrations by name, so adding `006` and `007` later works, but the numbering gap is intentional and should be filled before anyone is surprised by it.
- Telemetry code is safe to run before `008` is applied (it fails quietly and pauses writes for a minute, as tested).

## 8. Is `main` ready for local testing?

`main` itself: **no change, still the old tip.** The branch `perf/integrate-verified-optimizations` is ready and verified for local testing (checkout in its worktree and run `pnpm dev` or `pnpm build && pnpm start`). To get a consolidated `main`, apply section 4 once the original workspace is free.
