# Application performance audit

The [current application performance review](APPLICATION_PERFORMANCE_REVIEW.md) inventories the public and management workflows and records the latest quote and database measurements. This page captures the earlier navigation work.

## Dashboard navigation

The admin layout already preserved the sidebar, header and QueryClient. The benchmark marks the sidebar node and verifies its identity after every transition. The larger cost came from the catch-all route and its data dependencies. Overview and Calendar subscribed to the full workspace, including customer and booking history. Bookings, Enquiries, Customers and configuration pages waited for server prefetches even when the tab held usable results.

Overview now reads current schedule rows and database aggregates. Calendar reads a calendar month, padding for the displayed views, active overlapping reservations and adjacent appointments. Record editors still load the broader snapshot on demand. Separate route entry points allow Next.js to load the calendar bundle only on the Calendar route or on explicit navigation intent.

The authenticated server layout still verifies the owner and hydrates the shell and unread notification count. Full Overview document requests hydrate dashboard data there as well. Client navigation uses session-scoped TanStack Query. Authentication still checks the underlying session and active artist on every protected API request. Request-scoped memoisation is used where a Server Component needs the same owner twice.

## API and database

- Appointment lists paginate on the server. The database sorts narrower rows and projects the appointment data after pagination. Service-name and price sort expressions run only when selected.
- Creating or confirming a booking used to rewrite the details, service snapshots and activity of every historical booking whose display position shifted. The writer now batches edited records and updates positions separately. The validated timetable is reused to build reservations in the same transaction.
- Public quote reads settings and relevant services together inside the existing read-only transaction. Admin and public reads use range or row limits where applicable. Public submission and editor writes still validate schedules on the server, with the existing transaction lock and exclusion constraint.
- A legacy workspace snapshot still supports detail pages and transactional editor saves, including a drawer opened from Calendar. The snapshot and its write validation grow with history and remain the main data-layer work for larger installations.
- The write rehearsal exposed a failure when a customer submitted an enquiry near an existing appointment. The availability projection intentionally omits activity history. Outbox change detection now checks the status before reading activity and handles projected records without activity. An integration test covers this scenario.
- Redis protects public and authentication endpoints from abuse. Dashboard data reads do not use Redis. Resend sends after booking writes through the outbox and QStash. Password-reset email retains its existing delivery path. Image processing loads Sharp only when there is an actual upload.
- No extra indexes were added. The isolated database measurements compare bounded and full-history reads. PostgreSQL plans can differ with distribution, cache and scale.

## Browser and display

The calendar and chart remain dynamically loaded. The same views, labels, spacing and booking controls are used. Cache revalidation keeps the current results visible. Calendar loading state distinguishes a pending date range from a loaded range, and editing still uses the full schedule when an action requires it.

The benchmark captures browser script and main-thread timings. It does not isolate React component commit time. CSS, fonts and public images were inspected for changes related to this work. The approved interface uses the existing styles and assets.
