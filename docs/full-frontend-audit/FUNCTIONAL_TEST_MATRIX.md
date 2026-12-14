# Functional test matrix

Legend: PASS / FAIL / NOT IMPLEMENTED / NOT APPLICABLE / NOT TESTED. Source rows: `evidence/functional-*.json` (Playwright, production build, synthetic data) and `physical-browser-observations.md` (Chrome extension). Where a script failed on a selector and a later run or physical check settled it, the final status is shown with the basis. Several scripted failures were test-script problems, not product defects.

| Area | Check | Status | Basis |
| --- | --- | --- | --- |
| Enquiries | list, search, clear, 6 status filters, date range, 5 sorts, pagination | PASS | ENQ-01…40 |
| Enquiries | add note / request information / suggest date (inspect) | PASS | ENQ-50…52 |
| Enquiries | approve (commit, toast, chip) | PASS | physical #4, MTX-01 |
| Enquiries | approve conflicting time | PASS (409 shown) | physical #3 |
| Enquiries | decline, convert to booking | PASS | ENQ-55/56 |
| Enquiries | edit and save changes, activity history | PASS | ENQ-60/62 |
| Enquiries | unsaved-changes protection | FAIL | ENQ-61 → UX-03 |
| Enquiries | reserve time temporarily | NOT TESTED | ENQ-53 script timeout, not re-run |
| Enquiries | create quotation / save draft | PASS | ENQ-54b |
| Bookings | list, search, 4 tabs, date range, 5 sorts, pagination | PASS | BKG-01…40 |
| Bookings | create, edit, reschedule via form, note, cancel (dialog), mark completed | PASS | BKG-50…55 (fix run) |
| Bookings | conflict on create | NOT TESTED | BKG-56 hit "in the past" rule, overlap path untested here; overlap covered via enquiry approve |
| Calendar | Day/Week/Month/Agenda, nav, Today, Filters, Settings | PASS | CAL-2-*, CAL-30, physical #8 |
| Calendar | click empty slot → new booking | PASS | CAL-10 |
| Calendar | event click detail | PASS | CAL-11 |
| Calendar | drag reschedule + confirm dialog | PASS | physical #6/#7 |
| Calendar | resize → duration dialog | PASS | physical #11 |
| Calendar | drop onto occupied slot | FAIL (no feedback) | UX-01 |
| Calendar | touch drag on mobile | NOT TESTED | |
| Customers | list, search, filter, sorts, pagination, profile, edit, persist, add | PASS | CUS-01…70 |
| Customers | validation message | FAIL (raw JSON) | CUS-71 → UX-04 |
| Services | list, search, create, appears, edit price, deactivate, public sync | PASS | SRV-01…13, 15 (re-run) |
| Services | delete/archive | NOT IMPLEMENTED | SRV-14 (deactivate only) |
| Availability | working hours edit/persist/restore, block time, travel and rules tabs | PASS | AVL-01…20 |
| Availability | days off → add date | PASS | physical #10 |
| Website | tabs, edit and publish headline, public reflects, restore | PASS | WEB-01…04 |
| Website | image upload | NOT TESTED | no storage token (control present) |
| Settings | business profile, regional section, policies | PASS | SET-01/02/04 |
| Settings | account sign-in/password panel | NOT TESTED | SET-03 ended on a sign-in page; not resolved |
| Notifications | list, mark one, unread filter, mark all | PASS | NOT-01…04 |
| Workspace | account menu | PASS | GLB-02 |
| Workspace | global search results | NOT TESTED | dialog opens; typing not verified (UX-02) |
| Public | wizard steps, validation, submit, double-submit guard, portfolio viewer, services page — desktop and 390 px | PASS | PUB-01…40 |
| Public | contact form | NOT APPLICABLE | page has tel/mail links, no form |
| E-mail | real delivery | NOT APPLICABLE | no provider; 31 outbox rows `pending` |
| Auth | login, sign-out, invalid password | NOT TESTED beyond login used for setup |
| Physical device | any | NOT TESTED | emulation only |
