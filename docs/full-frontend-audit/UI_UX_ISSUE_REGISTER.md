# UI/UX issue register

Each issue: ID · route · component/file · repro · expected vs actual · evidence · measurement · root cause · confidence · fix · risk · verification · severity. Status: **Confirmed** (reproduced), **Suspected** (seen once or not re-verified). Environment: Chrome via the Claude extension and Playwright, desktop 1440 and 390 px emulation, local synthetic fixture. Performance-related UX gaps are in `MASTER_FIX_CHECKLIST.md` (NAV-01, OPT-01).

| ID | Sev | Status | Route / component | Repro | Expected → actual | Evidence | Root cause | Fix | Verify |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| UX-01 | P1 | Confirmed | `/admin/calendar`, `calendar-panels.tsx` drag end | Drag a booking onto a time held by another booking | Message explaining the conflict → silent snap-back, no dialog/toast | `physical-browser-observations.md` #12; `CAL-13` | rejected drop path has no user message | toast/inline conflict text | every rejected drop shows a message |
| UX-02 | P2 | Confirmed | top bar `GlobalSearch` | Click "Search workspace", type | caret in search field → focus on "Close dialog"; text lost | physical #9; `GLB-01` | dialog initial focus goes to first tabbable (close button) | focus input on open | typing works immediately |
| UX-03 | P2 | Confirmed | `/admin/enquiries/[id]` | Edit special requirements, click another enquiry | warning on unsaved changes → silently navigates | `ENQ-61` | no dirty-form guard | route guard + `beforeunload` | prompt appears |
| UX-04 | P2 | Confirmed (cause suspected) | `/admin/customers/new` | Save with empty name | "Enter your full name" under the field → raw JSON array of Zod issues | `CUS-71.png` | Zod issues serialised into the error text on the editor/API path (`directories.tsx:304-308` itself uses `issues[0].message`) | map issues to field messages | readable message, field highlighted |
| UX-05 | P3 | Confirmed | every `/admin/*` | open any route | distinct tab titles → "Bridal Studio" everywhere | physical tab title | single metadata title | per-route `metadata`/`generateMetadata` | titles differ |
| UX-06 | P3 | Confirmed | all admin pages | `ui-scan.txt` | consistent control heights, ≥ 40 px targets → heights 22–59 px; 31 small targets on Enquiries/Bookings lists, 15 on Availability | `evidence/ui-scan.txt` | ad-hoc heights per component | shared button/input sizes | scan shows ≤ 4 sizes |
| UX-07 | P3 | Confirmed | enquiry detail (4), login (1) | `ui-scan.txt` `nameless` | accessible names → unnamed controls (not yet identified) | ui-scan | missing `aria-label` | label them | axe-style scan = 0 |
| UX-08 | P3 | Suspected | Overview, Settings, public home | see `screens/` | clipped text (9 elements), header alignment, Settings policy copy mismatching behaviour, hero caption, headline wrap at 1280–1600 px | screenshots, ui-scan | various | triage during implementation | visual re-check |
| UX-09 | P3 | Confirmed | `/admin/availability` Days off | date input shows `mm/dd/yyyy` while studio uses Australia/Sydney | locale-appropriate format → browser-locale control | physical #10 | native `type=date` | acceptable; optional custom picker | – |

## Positive findings (confirmed)
Overlap protection works (409 with a clear message); reschedule/resize dialogs show current vs proposed times; approve → toast and status chip; public enquiry wizard passes all desktop and mobile steps including validation and double-submit guard; no horizontal overflow on any page; consistent 2 px focus outline; emails only queued (31 outbox rows, all `pending`).
