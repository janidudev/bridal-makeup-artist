# Full application UI/UX fix report

## Executive summary

Calendar availability now guides the artist to a usable booking time, and unavailable selections explain the conflict. The Week grid keeps readable day columns on phones. Mobile visitors can use the full public navigation, and the admin record lists and weekly working hours fit a 320 px viewport. The fixes use the existing booking rules, components and design tokens.

Tests use the fictional demo workspace and an isolated local database. Hosted authentication, storage and email delivery are outside the verified environment.

## Original issue resolution checklist

| Issue and result | Route and root cause | Implementation and verification |
| --- | --- | --- |
| ISSUE-001 · FIXED AND VERIFIED | `/admin/calendar`. The valid empty-slot failure did not reproduce in the current baseline. Invalid slot clicks and releases could dismiss the selection without explaining the conflict. | `calendar.tsx` and the ReUI time grid now explain rejected selections and give access to the date and time editor. A valid click uses the default duration or a shorter valid increment when space is limited. Playwright covered valid clicks, snapping, drag in both directions, scroll offsets, Escape, conflicts and explicit saves. [Day selection](/E:/AI/Codex/visualizations/2026/12/11/01a26609-501d-74b1-9477-26784cc24181/full-application-audit/calendar-day-selection-fixed.png) |
| ISSUE-002 · FIXED AND VERIFIED | `/admin/calendar`. Week columns shared the narrow viewport width. | `calendar.css`, `calendar.tsx` and the ReUI time grid now give each day a 128 px minimum track on phones and synchronise scrolling across the header, all-day and timed rows. The time rail stays visible. Playwright verified alignment, horizontal scrolling, view retention through resize and absence of page overflow. [320 px before](/E:/AI/Codex/visualizations/2026/12/11/01a26609-501d-74b1-9477-26784cc24181/full-application-audit/calendar-week-mobile-320-before.png) · [320 px after](/E:/AI/Codex/visualizations/2026/12/11/01a26609-501d-74b1-9477-26784cc24181/full-application-audit/calendar-week-mobile-320-fixed.png) · [390 px after](/E:/AI/Codex/visualizations/2026/12/11/01a26609-501d-74b1-9477-26784cc24181/full-application-audit/calendar-week-mobile-390-fixed.png) |
| ISSUE-003 · FIXED AND VERIFIED | `/admin/availability`. The working-hours row forced inputs and actions into a single wide line. | `settings.tsx` and `globals.css` adapt the weekly editor to smaller widths. Start, Finish and Remove fit together while the add action can sit below them. Browser tests covered two periods, removal, and responsive geometry. The existing settings suite exercised persistence and date exceptions. [Before](/E:/AI/Codex/visualizations/2026/12/11/01a26609-501d-74b1-9477-26784cc24181/full-application-audit/availability-mobile-before.png) · [After](/E:/AI/Codex/visualizations/2026/12/11/01a26609-501d-74b1-9477-26784cc24181/full-application-audit/availability-mobile-fixed.png) |
| ISSUE-004 · FIXED AND VERIFIED | `/`, `/about`, `/portfolio`, `/services`, `/contact` and `/book`. Mobile CSS hid the desktop links. | `site.tsx` and `globals.css` provide a mobile popover using the public route configuration. Tests exercised the route links, active page, keyboard opening, Escape, focus restoration and closing on navigation. [Before](/E:/AI/Codex/visualizations/2026/12/11/01a26609-501d-74b1-9477-26784cc24181/full-application-audit/public-mobile-navigation-before.png) · [After](/E:/AI/Codex/visualizations/2026/12/11/01a26609-501d-74b1-9477-26784cc24181/full-application-audit/public-mobile-navigation-fixed.png) |
| ISSUE-005 · FIXED AND VERIFIED | `/admin/calendar`. The date and filter popovers exposed dialog roles without names. | `calendar.tsx` gives each popover an accessible name. Playwright located both by their exposed names, dismissed them with Escape and verified trigger focus. |
| ISSUE-006 · FIXED AND VERIFIED | `/admin/calendar`. The generic default began around the current time even after working hours. | `calendar-data.ts` and `calendar.tsx` find an opening within studio-local working periods, using the configured interval and current reservations. The editor preserves manually selected ranges and offers the next available opening when needed. Booking and blocking are validated separately. Unit and browser checks covered split hours, after-hours, closed and occupied dates. [Day view](/E:/AI/Codex/visualizations/2026/12/11/01a26609-501d-74b1-9477-26784cc24181/full-application-audit/calendar-day-fixed.png) |
| ISSUE-007 · FIXED AND VERIFIED | `/admin/enquiries`, `/admin/bookings`, `/admin/customers` and `/admin/services`. Desktop tables overflowed mobile widths. | `data-table.tsx`, `appointments.tsx`, `directories.tsx` and `studio.css` render the same table rows as labelled mobile cards with sorting, pagination and direct record actions. Browser tests verified card content and record actions at both phone widths. [Enquiries before](/E:/AI/Codex/visualizations/2026/12/11/01a26609-501d-74b1-9477-26784cc24181/full-application-audit/enquiries-mobile-before.png) · [Enquiries after](/E:/AI/Codex/visualizations/2026/12/11/01a26609-501d-74b1-9477-26784cc24181/full-application-audit/enquiries-mobile-fixed.png) · [Bookings after](/E:/AI/Codex/visualizations/2026/12/11/01a26609-501d-74b1-9477-26784cc24181/full-application-audit/bookings-mobile-fixed.png) · [Customers after](/E:/AI/Codex/visualizations/2026/12/11/01a26609-501d-74b1-9477-26784cc24181/full-application-audit/customers-mobile-fixed.png) · [Services after](/E:/AI/Codex/visualizations/2026/12/11/01a26609-501d-74b1-9477-26784cc24181/full-application-audit/services-mobile-fixed.png) |
| ISSUE-008 · FIXED AND VERIFIED | `/admin`. A metric's label could not shrink enough to wrap in its flex layout. | `studio.css` lets metric labels shrink and wrap. Playwright verified zero document-level overflow in the focused test at 320 px. [Before](/E:/AI/Codex/visualizations/2026/12/11/01a26609-501d-74b1-9477-26784cc24181/full-application-audit/overview-statistics-mobile-before.png) · [After](/E:/AI/Codex/visualizations/2026/12/11/01a26609-501d-74b1-9477-26784cc24181/full-application-audit/overview-statistics-mobile-fixed.png) |
| ISSUE-009 · FIXED AND VERIFIED | `/admin/calendar`. Short logistical events are rendered at their true duration and can have small on-grid targets. | `calendar.tsx` and `calendar.css` provide a Schedule segments dialog in Day and Week with full-size controls for visible segments. The test opened a short traffic segment and its linked appointment. Agenda retains its expandable rows. [Week view](/E:/AI/Codex/visualizations/2026/12/11/01a26609-501d-74b1-9477-26784cc24181/full-application-audit/calendar-week-fixed.png) · [Agenda view](/E:/AI/Codex/visualizations/2026/12/11/01a26609-501d-74b1-9477-26784cc24181/full-application-audit/calendar-agenda-fixed.png) |

## Additional issues discovered

- The Overview exceeded the document width by 2 px at 320 px in the baseline. The metric wrapping fix removed it.
- Time input values had little space for the full AM/PM marker at 320 px. The weekly working-hours editor now uses the shared UI text size and narrower padding at the smallest widths.
- Password reset redirects to Login in demo mode. The redirect matched the application's configured demo behaviour.
- Existing calendar regression checks passed for appointment moves, cancellation, confirmed resizing, optimistic failure recovery, month navigation and Sydney daylight saving. Two simultaneous demo saves reserved a conflicting slot only once.

## Performance comparison

One local Chromium pass on a 320 px viewport measured navigation to `DOMContentLoaded`. Times are in milliseconds.

| Screen | Before | After |
| --- | ---: | ---: |
| Public home | 48.9 | 20.7 |
| Overview | 62.1 | 24.8 |
| Enquiries | 23.1 | 40.0 |
| Bookings | 28.7 | 28.5 |
| Calendar | 42.8 | 28.6 |
| Customers | 31.2 | 27.0 |
| Services | 48.3 | 25.8 |
| Availability | 33.6 | 25.5 |
| Median of these screens | 38.2 | 26.4 |

These are single-run warm local timings. They show variation between routes and provide a reference for repeat profiling. A separate 60-frame synthetic appointment drag at 1440 px measured 16 ms median, 28 ms at the 95th percentile and four frames above 25 ms. Cancelling that drag produced zero write requests. Sustained 60 FPS on representative hardware remains unverified.

## Responsive testing results

The production preview sweep made 232 route visits with no page-level overflow above the 1 px check threshold and no uncaught page errors. It covered all six public pages, the login and reset entry points, all ten main admin areas and the three create routes. Thirty-two record URLs were revisited at 1440 and 320 px. Two anonymised records from the audit were represented by equivalent fictional records in a disposable browser profile.

| Resolution | Scope |
| --- | --- |
| 1920 × 1080, 1366 × 768, 1280 × 720, 1024 × 768 and 768 × 1024 | Public and admin route sweep and all four calendar views |
| 1440 × 900 | Route sweep, detail pages and all four calendar views |
| 390 × 844 | Route sweep, all calendar views and focused mobile controls |
| 320 × 568 | Route sweep, detail pages, all calendar views and focused mobile controls |

Calendar screenshots cover [Day](/E:/AI/Codex/visualizations/2026/12/11/01a26609-501d-74b1-9477-26784cc24181/full-application-audit/calendar-day-fixed.png), [Week](/E:/AI/Codex/visualizations/2026/12/11/01a26609-501d-74b1-9477-26784cc24181/full-application-audit/calendar-week-fixed.png), [Month](/E:/AI/Codex/visualizations/2026/12/11/01a26609-501d-74b1-9477-26784cc24181/full-application-audit/calendar-month-fixed.png) and [Agenda](/E:/AI/Codex/visualizations/2026/12/11/01a26609-501d-74b1-9477-26784cc24181/full-application-audit/calendar-agenda-fixed.png). The responsive results include the measured route timings and viewport checks. [QA evidence and route results](/E:/AI/Codex/visualizations/2026/12/11/01a26609-501d-74b1-9477-26784cc24181/full-application-audit/responsive-results.json)

## Build and test results

| Check | Result |
| --- | --- |
| ESLint | Passed |
| TypeScript | Passed |
| Vitest | 22 passed, including local database integration |
| Playwright | 30 passed |
| Next.js production build | Passed |
| Additional isolated browser verification | Customer and service creation and editing, and notification read status after reload, passed at 390 px. Pagination with 180 customers, a long unbroken service name and empty booking and enquiry lists passed at 320 and 390 px |

The browser suite also covered public enquiry submission, enquiry-to-booking conversion, manual bookings, cancellation, rescheduling, availability and travel, service and portfolio publishing, image upload and calendar localisation.

## Remaining limitations

- Browser verification used Chromium and emulated touch. Physical phones, Safari, Firefox and screen readers were outside this pass.
- The full route sweep used the demo-sized workspace. The larger customer dataset and long service name were exercised in focused mobile checks.
- Hosted Supabase authentication, account recovery, live storage and actual email delivery require configured services. All writes here used disposable local data.
