# Observations made by physically driving Chrome through the Claude extension

Environment: the extension opened its own tab group (it could not see any of the owner's existing tabs). All interactions below were real pointer/keyboard input in that Chrome window against the **production build of `main` (2af8684) on port 3102** with a disposable local PostgreSQL fixture (synthetic data), except the two rows marked *3106*, which used the same build behind the simulated 240 ms-RTT database proxy. Timings come from instrumentation injected into the page (`performance.now()` around real clicks), not from the screenshot tool.

| # | Interaction (real input) | Result | Measured |
| --- | --- | --- | --- |
| 1 | Hover **Enquiries** 1.2 s, click | Route RSC and `POST /api/admin/appointments/enquiries` were both fetched before the click; none after | commit 32 ms, data ready 77 ms |
| 2 | Click an enquiry row (58 ms hover) | RSC (71 ms) and detail API (99 ms) fetched at pointer-down; skeleton shown 88 ms after commit | commit 75 ms |
| 3 | **Approve enquiry** on a seed enquiry whose time overlapped my first synthetic data | Server answered `409 The reservation overlaps another appointment or hold.` with a clear inline message | POST 93 ms |
| 4 | **Approve enquiry** on a clean synthetic enquiry (3 runs) | Success toast "Enquiry approved", status chip "Approved", next primary action "Create quotation" | click→first DOM change 5 ms, paint 24 ms, POST 87 ms |
| 5 | Same approval with `QueryClient.invalidateQueries` hooked | 3 invalidation waves: window-event handler (+176 ms), `BroadcastChannel.onmessage` in the same tab (+222 ms), `NotificationRefresh`/window handler (+247 ms) | 9 GETs for 1 POST: `shell` ×3, `notifications` ×2, enquiry detail ×3; 4 aborted |
| 6 | Calendar: drag a booking Wed→Thu | Confirmation dialog (current vs proposed start/end, duration) before any request | no request until "Confirm change" |
| 7 | Confirm the reschedule | Toast "Booking rescheduled", chip moves | POST 96 ms; then calendar ×3 (1 aborted), notifications ×2 |
| 8 | Calendar view buttons Day/Month/Agenda/Week and Next/Previous/Today | All respond without a loading state | 15–150 ms; month view 1 API call (16 ms) |
| 9 | Click the top-bar **Search workspace** | Dialog opens but focus lands on "Close dialog", not on the search field | typed text goes nowhere until the field is clicked |
| 10 | Availability → Days off → pick a date → Add date | "5 June 2027 · Closed all day" with "Set working hours" and a delete icon (special hours supported) | – |
| 11 | Calendar: drag the bottom handle of a booking | "Change booking duration" dialog (proposed end, 225 min) | – |
| 12 | Calendar: drag a booking onto a time occupied by another booking | **No dialog, no toast; the booking snaps back** | no feedback within 2 s |
| 13 | *3106 (remote DB)*: drag Wed←Thu, confirm | "Saving…" state at 53 ms, write completes after **18.3 s**, toast at 18.4 s, booking visibly in its new column at **22.9 s** (calendar refetch ×3, two aborted) | local DB: 96 ms |
| 14 | *3106*: sign-in and first calendar load | usable after ~8 s | – |

Not exercised physically (covered by scripts or not at all): drag-and-drop on mobile (touch), file uploads (no storage token), real e-mail delivery (no provider configured; all queued mail stayed `pending`).

Note on data created by the owner during the audit: two public enquiries were submitted through the wizard on the local fixture at 05:08 and 05:14 (Sri Lanka time) by someone other than my scripts; they appear as two customers named after the owner. No e-mail was sent (31 outbox rows, all `pending`). No evidence file contains them.
