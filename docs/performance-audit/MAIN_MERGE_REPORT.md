# Main merge report

Date: 14 December 2026 · **Status: promoted. `main` now contains the approved, verified performance improvements.** Nothing was pushed, deployed or applied to any database.

| Item | Value |
| --- | --- |
| `main` before | `348e934` |
| Feature commit | `4a3e427` `perf: integrate verified application optimizations` (79 files) |
| Documentation commits | `c23514d` merge report · `2c9353b` remove the excluded enquiry report link and reference code |
| **Promoted code state** | `main` = `2c9353b` (compare-and-swap from `348e934`), then this report's own follow-up commit (documentation only, same procedure) |
| Integration branch | `perf/integrate-verified-optimizations` (kept), worktree `E:\2026-2027 Clients\Bridal Makeup artists\bridal-main-integration` |

The final `main` commit hash is the latest commit on `main` (`git log -1 main`). It is not written here because a file cannot contain the hash of the commit that holds it.

## 1. Where the approved work lived

The source branch `perf/sidebar-navigation-phase-0-1` was stale: the other task kept working in the original workspace after it was seeded (mobile table work, Web Vitals storage migration `008`, report updates), and none of the approved work was committed anywhere. Every approved change was therefore extracted from the **original working tree**, read-only. No sidebar Phase 1 code is included.

## 2. Features integrated

| # | Feature | Files | Evidence |
| --- | --- | --- | --- |
| 1 | Public JavaScript bundle | `components/display.tsx`, `shared.tsx` (extraction hunks only), `gallery-image.tsx`, `brand-marquee.tsx`, `site.tsx` (3 import hunks), `editorial-motion.tsx`, `editorial-interactions.tsx`, `editorial-preview.tsx`, `quote-review.tsx`, login, reset-password, `sign-in-form.tsx`, `app/layout.tsx`, `admin/layout.tsx` | `IMPLEMENTATION_REPORT.md` Phase 1 |
| 2 | DB idle timeout 20 s → 120 s | `lib/backend/db.ts` | Phase 2 |
| 3 | Web Vitals reporting | `web-vitals-route.ts`, `web-vitals.ts`, `components/web-vitals.tsx` | Phase 3 |
| 4 | Vitals endpoint and Neon storage | `app/api/vitals/route.ts`, `lib/backend/vitals-store.ts`, migration `008`, `database/reports/web_vitals_percentiles.sql`, `scripts/web-vitals-report.mjs`, `vitals:report` script | Phase 5 |
| 5, 6 | Mobile Enquiries and Customers first-visit JS (**partial**) | `features/admin/data-table.tsx`: `useLegacyTable` → `useTable` with only the used features registered | Phase 4, `MOBILE_OPTIMIZATION_REPORT.md` |
| 7 | Tests | `tests/web-vitals.test.ts`, `tests/vitals-store.test.ts` | |
| 8 | Docs | checklist, five audit reports, 46 evidence files, this report | |
| 9 | Migration file | `008_web_vitals_events.sql` (file only) | |

### Caveats on items 5 and 6
- `appointment-list.tsx` is an untracked file from an earlier refactor and `data-table.tsx` also carried an unrelated mobile-only rendering change, so neither could be isolated onto the old `HEAD`. Only the table-library migration was re-applied by script. **The memoised appointment columns are not included.** The saving comes from the migration (`table-core` 102 KB → 28 KB raw), but the 26 % and 12 % timings in `MOBILE_OPTIMIZATION_REPORT.md` were measured on the full working tree and were **not** re-measured on this subset.
- `MOBILE_OPTIMIZATION_REPORT.md` and `IMPLEMENTATION_REPORT.md` describe the appointment-list change, which is not in the tree.
- The detailed enquiry write-up (`ENQUIRY_VERIFICATION_REPORT.md`) concerns a real customer enquiry and is deliberately not in the repository. Its links, and the enquiry's reference code, were removed from `IMPLEMENTATION_REPORT.md` and `CHECKLIST_STATUS.md`. No customer personal information is in the committed docs; all existing audit evidence files were kept unchanged.

### How mixed files were isolated

| File | Kept | Left out (unrelated) |
| --- | --- | --- |
| `site.tsx` | 3 import hunks | 8 (fonts, back-to-top link, …) |
| `editorial-motion.tsx` | 2 (BrandMarquee extraction) | 4 (reduced-motion edits) |
| `shared.tsx` | 6 (helper extraction) | 7 (Badge statuses, `Confirm` variant) |
| `package.json` | `vitals:report` | `services:seed` |
| `data-table.tsx` | migration only | mobile conditional rendering |

## 3. Excluded

Sidebar Phase 1 (`NavPending`, pending style, `admin/loading.tsx`) and the sidebar audit reports and evidence; appointment-list column memoisation; public caching redesign; calendar and overview chart work; region migration; `ACTIVE_APPLICATION_DIAGNOSTIC.md`; `ENQUIRY_VERIFICATION_REPORT.md`; `docs/performance/*`; `docs/SYSTEM_FEATURES.md`; the predictive-prefetch and profiling layer; measurement tooling config (`next.config.ts`, `.gitignore`, `eslint.config.mjs`, `tsconfig.json`, `playwright.config.ts`, `scripts/benchmark-navigation.mjs`); migrations `006` and `007`; all other feature work.

## 4. Promotion and safety checks

Checked immediately before the update, in the original workspace:

| Check | Result |
| --- | --- |
| On `main`, `HEAD` = `348e934` | yes |
| Staged changes | none |
| Merge, rebase, cherry-pick, revert, `index.lock` | none |
| Branch descends from `348e934` | yes (3 commits at that time) |
| Branch changes only approved paths | 80 paths, all under `src/`, `tests/`, `docs/`, `database/`, plus `scripts/web-vitals-report.mjs` and `package.json` |
| Other task idle | **Best evidence only, not proof:** no file in the original was modified in the previous 15 minutes and no test, benchmark, build or browser-automation process was running. Only your `next dev` and an old `next start` run from that folder; neither is affected by an index update |

Commands run in the original workspace, exactly:

1. `git update-ref refs/heads/main 2c9353b 348e934` (compare-and-swap)
2. `git read-tree HEAD` (index only)

No stash, reset, restore, clean, checkout or delete was run. Before and after, a SHA-256 manifest of all 220 uncommitted files shows **0 files whose content changed**.

### Reconciliation (measured)

| Category | Count | Meaning |
| --- | ---: | --- |
| Became clean (identical to the new `HEAD`) | 72 | the approved files the original already held |
| Still modified | 7 | five mixed files (`package.json`, `shared.tsx`, `data-table.tsx`, `editorial-motion.tsx`, `site.tsx`) now show only their unrelated hunks; `IMPLEMENTATION_REPORT.md` and `CHECKLIST_STATUS.md` show the old text that still has the enquiry link and reference code |
| In `HEAD` but missing from the original folder | 1 | this report; it exists only on the branch, so the original showed it as deleted until a copy was added (see below) |

Do not run `git commit -a` or `git checkout -- .` in the original workspace.

## 5. Final verification (at `main`'s code commit `2c9353b`, in the integration worktree)

Run there so the original folder's `.next` and your dev server were not disturbed. The original working tree contains unrelated work, so a build there would not test `main`.

| Check | Result |
| --- | --- |
| `tsc --noEmit` | pass |
| ESLint, whole repository | pass, 0 errors, 0 warnings |
| Unit tests | **55 / 55** with `--no-file-parallelism`. A parallel run crashed two PGlite workers earlier (the known memory-pressure crash), so that file pair needs serial execution on this machine |
| Production build | pass, `/api/vitals` listed |
| E2E demo mode | not rerun after promotion (only documentation changed since); **35 / 35** on code commit `4a3e427` |
| Web Vitals storage harness | **20 of 21** checks pass on `4a3e427`. It fails at its own `truncate` step (`CONNECTION_CLOSED` after a 61 s wait), identically in the earlier worktree, cause not found. The 500,000-row cap, report-script and database-down checks were therefore **not** re-verified here; the earlier 25/25 result came from the original working tree |

No flaky E2E test failed in the promoted-commit run, but the working-tree suite's two known flaky tests (`calendar.spec.ts:194`, `enquiry-v2.spec.ts:3`) are **not part of this tree** and remain unfixed in the original.

## 6. Remaining uncommitted work (original workspace)

About 148 files remain uncommitted: the other task's feature work (quotes, enquiry approval, booking wizard, email, calendar, appointment-list refactor, predictive prefetch and profiling layer), its 15 extra E2E tests, measurement tooling config, migrations `006` and `007`, the unrelated hunks of the five mixed files, unrelated docs and `docs/performance/*`, and the sidebar audit documents. The sidebar Phase 1 change and navigation measurement tooling remain uncommitted in worktree `bridal-navigation-perf`, awaiting your content-delay decision. Nothing was deleted anywhere.

## 7. Database migration status

- `008_web_vitals_events.sql` is committed as a file. **Not executed.** `pnpm db:migrate` was not run; production Neon was not touched.
- Production has migrations 001 to 004 applied (per `IMPLEMENTATION_REPORT.md`, not rechecked). `pnpm db:migrate` applies every pending file in order, so from this tree it would apply `005` and `008` together. Do not run it until you have decided to.
- `main` has `001` to `005` and `008`; `006` and `007` exist only in the original working tree. The runner records migrations by name, so adding them later works, but the numbering gap is real.
- Telemetry is safe to deploy before `008`: writes fail quietly and pause for a minute (tested).

## 8. Is `main` ready for local testing?

Yes for the approved scope: `main` builds, type-checks, lints and passes 55 unit tests. It is **not** the full application you run today: it lacks the other task's uncommitted features, so the dev server in the original folder (which has them) is still the one to use for daily work. Nothing was pushed.
