# Master fix checklist (deduplicated, prioritised)

Source of truth for the coordinated implementation task. Nothing here has been implemented; the audit changed no application source. Evidence paths are relative to `docs/full-frontend-audit/`. Line numbers refer to `main` at `2af8684` (worktree `bridal-final-integration`). "Confirmed" = reproduced and measured. Measurements marked *(sim-remote)* come from the 240 ms-RTT database proxy (a developer machine talking to Neon `us-east-1`), **not** from a deployed Vercel function.

**Reading guide.** P0 = fix first, user-visible slowness whose cause is proven. P1 = clear defect or large inefficiency. P2 = real but smaller or conditional. P3 = polish. The single most important finding: **there is no frontend regression.** The `baseline` build and `main` perform the same (matrix runs A vs F, C vs G). The slowness the owner feels is the database round-trip count multiplied by a remote database, plus the dev server.

## P0

### DATA-01 Every API request pays ≥ 3 sequential auth statements before any data read
- **Where:** `src/lib/backend/server.ts:9-18` (`artist()` = `getSession` then `select 1 from studio.artists`), `src/lib/backend/auth.ts:10-30` (no `session.cookieCache`), `src/lib/backend/db.ts` (two pools; `prepare:false`).
- **Measured:** 4 SQL statements for `/api/admin/shell` and the notification summary, 5 for lists/dashboard/detail, 8 for the `/admin` document (`evidence/perf/sql-statements.txt`). With `prepare:false` each statement costs about two network round trips. Remote-DB p50: shell 1768 ms (≈7.3 RTT), dashboard 2048, calendar 2046, enquiries list 2042, detail 2558 (≈10.6 RTT) vs 6–14 ms on loopback (`evidence/perf/api-latency.txt`).
- **Root cause:** session lookup is a DB read on every request (session row, then user row, then artist row), on a different pool from the data query, and unprepared statements double the cost.
- **Fix:** (1) enable Better Auth `session.cookieCache` (short maxAge, e.g. 60–300 s) so the session/user rows are not read per request; (2) fold the artist check into one query or cache it in the same signed cookie payload; (3) evaluate `prepare:true` on the pooled endpoint only if Neon's pooler mode supports it (test, don't assume). 
- **Risks:** revocation lag equal to cache maxAge; sign-out must clear the cache cookie. Keep `requestArtist` (`React.cache`) as is.
- **Acceptance:** statements per `/api/admin/shell` ≤ 2; sim-remote shell p50 ≤ ~800 ms; sign-out and deactivated artist still blocked within the chosen maxAge; auth tests pass.
- **Confidence:** high (mechanism and statement counts exact; absolute remote times simulated).

### DATA-02 Writes run the whole workspace through one transaction with sequential per-row upserts and an unbounded notice list
- **Where:** `src/lib/backend/repository.ts` `executeWorkspaceCommand` 725–750 (advisory lock 724301, `getWorkspace` 76–110, `validateScheduleChange`, `apply` 467–597, `sync`), `src/lib/commands.ts:126-140` (`notify` does `unshift` into an ever-growing `notices` list), `studio/appointment-writes.ts` (`writeAppointment`).
- **Measured:** approve enquiry = **78 SQL statements** including the refetch burst, 20 of them `insert into studio.notifications` (`evidence/perf/sql-statements-writes.txt`); local 56 ms but **12.4 s** on sim-remote (`mutation-latency.txt`); calendar reschedule **18.3 s** sim-remote (`physical-browser-observations.md` #13) vs 96 ms local. An internal note on the same remote DB took 4.6 s.
- **Root cause:** each write rereads the workspace and rewrites changed collections row by row (one statement per row, each ≥ 2 RTT on a remote DB); the notices list grows without a cap so each approve re-upserts more rows over time.
- **Fix:** cap/trim `notices` (retention window or count) and upsert only rows whose content changed (diff against the loaded state); batch upserts (`unnest`/multi-row `insert … on conflict`) so N rows cost 1 statement; read only the appointment(s) and reservations touched rather than the whole workspace.
- **Risks:** reservation exclusion constraint (`reservations_during_excl`, mapped to 409 in `http.ts`) and the advisory lock must keep the same guarantees; run the 409 overlap test (physical observation #3) and the PGlite suite.
- **Acceptance:** approve ≤ 15 statements; sim-remote approve < 2.5 s, reschedule < 2.5 s; 409 overlap still returned; notifications still created.
- **Confidence:** high.

## P1

### DATA-03 One write triggers three invalidation waves (window event + same-tab BroadcastChannel echo + NotificationRefresh)
- **Where:** `src/lib/query-provider.tsx:78-136` (`publishStudioChanges`, `invalidate`, BroadcastChannel handler), `src/features/admin/server-state.tsx:76-138` (`NotificationRefresh`), writers `appointments.tsx:413-425`, `calendar-panels.tsx:573`.
- **Measured:** approve → 9 API calls (1 POST + 8 GET: shell ×3, notifications ×2, detail ×3), 4 aborted; reschedule → calendar ×3 (1–2 aborted) + notifications ×2; internal note → 2 detail GETs (`evidence/perf/invalidation-matrix.txt`). The three handler timestamps were +176/+222/+247 ms after the POST.
- **Root cause:** `publishStudioChanges` both dispatches a window event and posts to a BroadcastChannel; the publishing tab handles both, and `NotificationRefresh` invalidates again when summary revisions change.
- **Fix:** tag each message with a per-tab id and ignore own-origin BroadcastChannel messages (keep cross-tab sync); make `NotificationRefresh` skip revisions already produced by this tab's own mutation (or dedupe by revision); optionally debounce `invalidate()` by one tick so topics coalesce into one pass.
- **Acceptance:** approve ≤ 4 GETs and 0 aborted; reschedule ≤ 2 GETs; a second tab still updates within ~1 s.
- **Confidence:** high.

### NAV-01 No feedback until the route commits (Phase 1 not on `main`)
- **Where:** `src/features/admin/shell.tsx`, `prefetch.tsx` (`AdminPrefetchLink`); no `loading.tsx`/`useLinkStatus` pending state on sidebar links.
- **Measured:** feedback occurs ≈ 20–40 ms *after* commit; with 150 ms network latency nothing visibly changes for ≈ 450 ms (feedback 451/463/547 ms, matrix §5 run B); on sim-remote the click is silent for ≈ 2 s *(sim-remote)*.
- **Fix:** add pending state on the clicked link (`useLinkStatus`) and a route-level skeleton/`loading.tsx`; this is the previously approved Phase 1 item — decide to include it.
- **Acceptance:** pressed/pending style within 50 ms of pointer-down on every sidebar link, on all routes.
- **Confidence:** high.

### NAV-02 Non-Overview routes are client-only on direct load and refresh
- **Where:** `src/app/(dashboard)/admin/page.tsx` (only Overview server-prefetches), `[...path]/page.tsx` and `calendar/page.tsx` do not.
- **Measured:** direct load ready: Overview 2.2 s vs 4.0–4.6 s for every other route *(sim-remote desktop)*; 6.8–7.4 s on emulated mobile (matrix §4 runs D/E). Loopback hides it (0.27–0.41 s).
- **Root cause:** HTML → JS → client API fetch waterfall; first API call is only issued after hydration.
- **Fix:** server-prefetch and dehydrate the first-page query per route (as Overview does), after DATA-01 lowers its cost; keep hover prefetch for in-app navigation.
- **Acceptance:** direct-load ready for each route ≈ Overview's + ≤ 15 %.
- **Confidence:** high.

### OPT-01 Optimistic/instant UI exists only for services and customers
- **Where:** `record-mutation.ts` (optimistic + rollback) vs `appointments.tsx` (`mutateAsync`, server-confirmed), `calendar-panels.tsx:540-630` (direct `api()` call, no cache patch), `useSaveConfiguration`, notifications mutation (`server-state.tsx:186-200`).
- **Measured:** reschedule on sim-remote: "Saving…" at 53 ms (good), toast at 18.4 s, chip moved at **22.9 s** — 4.5 s *after* the toast because the calendar cache is not patched and waits for a refetch *(sim-remote)*. See the per-section table in `NAVIGATION_AND_DATA_FETCHING_REPORT.md`.
- **Fix:** patch calendar/list/detail caches with `setQueryData` on success (or optimistically with rollback) for reschedule, status changes, notes, mark-read; keep server confirmation for conflicts (409) with rollback.
- **Acceptance:** UI reflects the change ≤ 100 ms after confirm on any DB latency; 409 rolls back with a visible message.
- **Depends on:** DATA-03 (otherwise the refetch burst overwrites the optimistic state).

### UX-01 Dragging a booking onto an occupied time gives no feedback
- **Where:** `src/features/admin/calendar-panels.tsx` (drag end handling around the reschedule dialog).
- **Observed:** drop on Fri 10:00 while another booking is there: no dialog, no toast, booking snaps back (`physical-browser-observations.md` #12; script CAL-13 agrees).
- **Fix:** show a toast/inline message ("That time overlaps Ava Wilson's booking") or open the dialog with the conflict warning.
- **Acceptance:** every rejected drop shows a message ≤ 300 ms.

## P2

### DATA-04 Invalidation topics are broader than the data they change
- **Where:** `query-provider.tsx:78-136`; writers listed in `evidence/static-query-map.md`.
- **Confirmed:** note on enquiry → also marks *booking detail* stale; booking edit → dashboard/calendar/notification lists; customer edit → dashboard+calendar; settings/availability/website save → other config pages + dashboard + calendar; reschedule publishes `customers` though customers do not change; `appointment-activity` invalidates **every** cached detail (`evidence/perf/invalidation-matrix.txt` MTX-01…09). Stale-marked inactive queries refetch on next visit (a hidden cost on the next navigation, not an immediate request).
- **Fix:** narrow topics per mutation (reschedule: `bookings`,`calendar`,`notifications` only; activity: only the affected id); invalidate with `refetchType:"active"` where the page is not open.
- **Acceptance:** MTX matrix shows no stale entry that the write did not affect.

### NAV-03 Calendar is the slowest route
- **Measured:** cold ready 504 ms vs 84–137 ms for other routes (loopback), skeleton always shown; response 36.8 KB, 2046 ms *(sim-remote)*; Settings shows a skeleton too (360 ms).
- **Fix:** trim payload to the visible week/month, prefetch chunk on hover (already), compress/shape fields; after DATA-01/NAV-02.

### UX-02 Global search dialog opens with focus on "Close dialog"
- **Observed:** after clicking Search, typed text goes nowhere (`physical-browser-observations.md` #9). **Fix:** autofocus the input (`autoFocus`/`initialFocus`). **Not verified:** result rendering after typing (script and physical typing inconclusive).

### UX-03 No unsaved-changes protection on enquiry detail (ENQ-61)
- Navigating away with edited fields shows no prompt. Fix: `beforeunload` + in-app route guard when the form is dirty.

### UX-04 Customer validation shows raw Zod JSON (CUS-71)
- Empty name → message rendered as a JSON array (`origin`, `code`, `minimum` …) rather than "Enter your full name". Root cause not isolated: client path `directories.tsx:304-308` uses `issues[0].message`, so suspect the editor/server error path (`ProductionCustomerEditor`, `http.ts` error body). Fix: map Zod issues to field messages.

### ENV-01 The owner's dev server (port 3000) runs against Neon
- Dev adds 1.8 MB (vs 0.42 MB) JS transferred, 11.7 MB raw, devtools, and every API ≈ 2 s remote. Not a code defect; document "use `next build && next start` + local DB for performance judgement". Not measured on 3000 itself (not touched).

## P3

| ID | Issue | Fix | Evidence |
| --- | --- | --- | --- |
| NAV-04 | 338 KB JS shared by every non-Overview route (catch-all), 300 KB on Overview | split per route if needed; not a regression (F = A) | matrix §4 |
| UX-05 | Page `<title>` is "Bridal Studio" on every admin route | per-route titles | physical tab title |
| UX-06 | Button/input heights vary (22–59 px) and many small targets (31 on list pages) | standardise control heights; ≥ 40 px touch targets | `ui-scan.txt` |
| UX-07 | Unnamed controls: 4 on enquiry detail, 1 on login (not yet identified) | add `aria-label`s | `ui-scan.txt` |
| UX-08 | Clipped text on Overview (9 elements), header alignment, Settings policy copy vs behaviour, hero caption, headline wrap at 1280–1600 px | review per screenshot during implementation (details not re-verified after compaction; marked **suspected**) | `screens/` |
| ENV-02 | Stale server on 3126 | owner to stop | process list |

## Dependency order
DATA-01 → NAV-02 (cheaper server prefetch) → DATA-02; DATA-03 → OPT-01; NAV-01 independent; UX-* independent. Re-run `evidence/perf` scripts after each (see `PERFORMANCE_REGRESSION_REPORT.md` §6).

## Not defects / withdrawn
- Mobile home LCP 5 s: not reproducible (1.3–1.6 s controlled).
- SRV-15 "inactive service still on public page": caused by a failed test step; re-run shows the service is removed.
- Hover-prefetch correctness: working (see navigation report).
