# Navigation and data-fetching report

Answers to the ten questions. Evidence in `evidence/perf/` and `evidence/static-query-map.md` (route → component → query → endpoint → freshness map and invalidation fan-out table).

## 1. Invalidations per action (question 1, 2, 3)
Measured with `QueryClient.invalidateQueries` hooked on the production build (`invalidation-matrix.txt`). "Stale" = cached queries marked invalid that the action did not affect (they refetch on next visit).

| Action | API calls | GET refetches (aborted) | Stale-marked besides the target |
| --- | ---: | ---: | --- |
| Approve enquiry | 9 | 8 (4) | dashboard, calendar, notifications list, enquiries list ×2 |
| Internal note | 3 | 2 (1) | booking detail |
| Edit booking time | 6 | 5 (3) | dashboard, calendar, notifications list |
| Edit service price | 3 | 0 (1) | dashboard, calendar |
| Edit customer notes | 5 | 2 (3) | dashboard, calendar |
| Save settings | 5 | 4 (2) | dashboard, calendar, availability config |
| Save availability | 5 | 4 (2) | dashboard, calendar, settings config |
| Publish website | 5 | 4 (2) | dashboard, calendar, availability+settings config |
| Mark notification read | 6 | 5 (2) | none |
| Calendar reschedule (physical Chrome, not scripted: the Playwright drag could not trigger it) | 6 (POST, calendar ×3, notifications ×2) | 5 (3 aborted on the sim-remote run) | `customers` topic published though customers are unchanged |

- **Duplicate invalidation of the same query: confirmed.** `publishStudioChanges` dispatches a window event *and* a BroadcastChannel message, both handled by the publishing tab, and `NotificationRefresh` invalidates a third time (waves at +176/+222/+247 ms). Result: `shell` ×3, `notifications` ×2, enquiry detail ×3 for one POST. (DATA-03)
- **Broad invalidation hits unrelated pages: confirmed, but deferred.** Topics fan out by `key[2]` (`static-query-map.md`); other pages' queries are marked stale, so the cost appears as a refetch when the user next opens them (no immediate network). `appointment-activity` invalidates *all* detail queries; settings-type saves invalidate every config query. (DATA-04)

## 2. Write latency by section and optimistic architecture (question 9)
| Section | Mutation | UI update path | Optimistic? | Gap |
| --- | --- | --- | --- | --- |
| Enquiries/Bookings | `appointmentWrite.mutateAsync` | `setQueriesData` after server answer, then publish | no (server-confirmed) | waits for DATA-02; 12.4 s approve sim-remote |
| Calendar | direct `api()` POST | dialog shows "Saving…"; chip moves after refetch | no | chip moves 4.5 s after toast sim-remote |
| Customers, Services | `record-mutation.ts` | optimistic list update + rollback | **yes** | works; refetch burst after |
| Availability, Settings, Website | `useSaveConfiguration` PATCH | after server answer | no | each config query refetches (4 GETs) |
| Notifications | mutation `onSettled` | refetch list+summary | no | 6 calls for a mark-read |
| Overview | read-only | – | n/a | |

Conclusion: the optimistic architecture works in **Customers and Services only**; elsewhere the UI waits for the server and then for a refetch (OPT-01).

## 3. Prefetch (questions 4, 5)
See Performance report §4. Prefetched results are consumed (keyboard run: 75–487 ms vs 2100–2265 ms, no API request after click). `AdminPrefetchLink` fires at 65 ms hover / focus / pointerdown; scheduler 2 concurrent, 12 queued; skipped under Save-Data/2G/hidden tab/offline. Overview is the only route also server-prefetched.

## 4. Server-side round trips (questions 6, 7)
Per request: session row, user row, artist row (3 sequential statements; two pools), then data. `/admin` document = 8 statements, shell = 4, lists/detail/dashboard = 5, notification summary = 4–5 (`sql-statements.txt`). With `prepare:false` ≈ 2 RTT per statement → 7–10 RTT per API call.
**Is 240 ms realistic?** For a server running on the owner's machine in Sri Lanka against Neon `us-east-1` it is a plausible figure (typical 230–280 ms) — this matches the user's port-3000 setup. For a Vercel function in the database's region it is **not** realistic (RTT 1–5 ms; the same 7–10 RTT would cost ~10–50 ms). Deployed numbers were not measured.

## 5. Dev (3000) vs production (3102) (question 8)
`dev-check.txt`: dev ships 39 scripts / 1819 KB transferred / 11.7 MB raw vs 22 / 417 KB / 1.4 MB; React Query devtools and HMR present; heap 38 vs 12 MB. Loopback cold ready p50: dev 277–607 ms vs prod 58–504 ms; warm 54–224 vs 22–146 ms. Direct load 0.62–0.82 s vs 0.27–0.41 s. On top of that the owner's dev server talks to Neon (each API ≈ 2 s). The 3000 instance itself was not measured.

## 6. Same problems across all sections (question 10)
| Section | DATA-01 auth RTT | NAV-01 no feedback | NAV-02 direct load | Optimistic | Broad invalidation | Other |
| --- | --- | --- | --- | --- | --- | --- |
| Overview | yes | yes | server-prefetched (ok) | n/a | stale on every write | – |
| Enquiries | yes | yes | client-only | no | yes | no unsaved-changes guard |
| Bookings | yes | yes | client-only | no | yes | – |
| Calendar | yes | yes | client-only, slowest | no | yes | silent snap-back on conflict |
| Customers | yes | yes | client-only | yes | dashboard+calendar | raw Zod error |
| Services | yes | yes | client-only | yes | dashboard+calendar | – |
| Availability | yes | yes | client-only | no | all config | – |
| Website | yes | yes | client-only | no | all config | – |
| Settings | yes | yes (skeleton 61 ms) | client-only | no | all config | – |
