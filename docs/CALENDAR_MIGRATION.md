# Calendar replacement

The calendar uses the shared Radix ReUI source from the [all views](https://reui.io/components/event-calendar/c-event-calendar-1), [custom chips](https://reui.io/components/event-calendar/c-event-calendar-4) and [drag-to-book](https://reui.io/components/event-calendar/c-event-calendar-5) examples. Adopt controlled views and display settings, custom event rendering and constrained drag-to-select. Keep the source and UI dependencies isolated from the app’s shared controls.

Project the existing timetable and booked records into calendar events. Validate initial selection against working windows and unfiltered reservations. Hand the selected interval to the existing booking or block editor, where final validation still runs with booking details and transactional checks.

Store display preferences in the existing workspace settings record. No database migration is required. Verify four views, short travel segments, desktop dragging, keyboard and touch selection, filtering, holds and cancellation. The week view opens by default on a wide display. Phones open day view when week is the saved default. Open a marked clock-change date in day view to read its local time axis. The calendar shows return legs calculated by the existing timetable, such as travel from a venue to a subsequent studio booking.

The production-build browser suite verifies the calendar alongside the existing enquiry, booking and website workflows. The scheduling tests cover holds, overlapping periods and Sydney daylight-saving transitions. ReUI and shadcn registry license notices are in `src/components/reui`.

## Interaction and layout refinement

The screenshot audit traced Month’s bottom-aligned date numbers to the cell layout and its clipped rows to the fixed height. The date controls now precede the event list in reading order. Month has one scrollable week stack with matched header and body tracks. The Day and Week share a minute-based time grid, a compact toolbar, separate hour and subdivision lines, and stable scroll positioning. Agenda groups bookings into a column layout and puts operational segments under their booking in expandable lists.

ReUI owns pointer activation, snapping, auto-scroll, event lanes, and previews. A slot or range opens the existing appointment editor inside the calendar. Move and resize gestures preview candidate timings against the same scheduling engine, then ask for confirmation before writing. A preview reuses existing phases when the booking and its immediate predecessor match the current timetable. The commit recalculates against the latest repository state and restores the original view on failure. The original appointment ID and service snapshots travel with a move.

The repository retains IndexedDB transactions in the demo. In Supabase mode the workspace update still uses the authenticated `/api/workspace` endpoint, revision checks, an advisory lock, server-side validation, and reservation range exclusion. Preferences extend the existing settings JSON. Manrope is self-hosted on the calendar route and Inter is used in the wider application.

Slot entry and the appointment editor also work with the keyboard. Week edits on a daylight-saving transition date open or direct the artist to Day view, where the timeline can show a skipped or repeated hour accurately. Month bookings keep local start time when moved across dates. The full workspace snapshot remains the source of booking and routing context. Rendering is projected into the active calendar range.

### Files changed

- Calendar composition, presentation, editor entry and date groups live in `src/features/admin/calendar.tsx`, `calendar.css`, `calendar-agenda.tsx`, `calendar-data.ts`, `calendar-panels.tsx`, `calendar-booking.ts` and `appointments.tsx`.
- ReUI gesture, event, time-grid and month rendering changes live in `src/components/reui/event-calendar`. The preference and schedule changes are in `src/lib/model.ts`, `src/lib/schedule.ts` and `src/lib/supabase/validation.ts`.
- The Manrope asset package is pinned in `package.json` and `pnpm-lock.yaml`. Interaction and scheduling coverage is in `tests/e2e/calendar.spec.ts` and `tests/calendar.test.ts`.
