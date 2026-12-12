# MASTER PROMPT: Complete Production Backend Architecture and Implementation Plan

## 1. Project objective

Design the complete production-ready backend architecture and implementation plan for the existing Lumière Bridal Booking Management System.

The existing application is a booking management system and configurable portfolio website designed for independent bridal artists, makeup artists, mobile makeup artists, beauty studios and small to medium-sized beauty businesses.

The frontend, dashboard, customer booking experience, calendar, design system and core business workflows already exist.

The objective is to replace any remaining demo-only persistence, mock functionality and incomplete backend implementations with a reliable, secure, lightweight and extremely responsive production backend.

Do not rebuild the frontend.

Do not redesign the approved user interface.

Do not introduce unnecessary features or complexity.

The entire application should feel fast, smooth, reliable and effortless to use.

## 2. Required technology stack

Use the following core backend technologies:

- Next.js App Router.
- TypeScript with strict type checking.
- Neon PostgreSQL.
- Upstash Redis.
- Upstash QStash.
- Resend.

Evaluate and preferably use:

- Drizzle ORM for database queries and migrations.
- Better Auth for authentication.
- React Email for transactional email templates.
- Zod for validation.
- Vercel Blob or an appropriate secure object storage provider for media.
- Vitest for unit and integration testing.
- Playwright for browser testing.
- Vercel for deployment.

Inspect existing dependencies before introducing replacements.

Use compatible stable package versions.

Verify current official documentation for each integration.

Do not install unnecessary packages.

Do not introduce a separate Express, NestJS or standalone backend server unless a demonstrated technical requirement makes it necessary.

Use Next.js as the full-stack application framework.

## 3. Current application inspection

Before planning the backend, inspect the complete existing repository.

Review:

- MASTER.md.
- Product requirements.
- Architecture documentation.
- Database schema documentation.
- Booking workflow documentation.
- Development progress.
- Previous audit reports.
- Existing application routes.
- Existing UI components.
- Existing data models.
- Repository implementations.
- IndexedDB persistence.
- Demo records.
- Local storage usage.
- Existing Supabase integration.
- Existing authentication.
- Existing server actions.
- Existing API routes.
- Scheduling engine.
- Availability engine.
- Travel calculations.
- Calendar integration.
- Customer booking forms.
- Admin forms.
- Website management.
- Notifications.
- Environment configuration.
- Existing tests.

Identify what is fully implemented, partially implemented, mocked, missing or incorrectly implemented.

Determine which existing code can be reused.

Identify all places where the frontend currently depends on fictional data or browser-only persistence.

Do not assume the current backend is correctly implemented.

## 4. Planning mode requirements

This task begins in Plan Mode.

Do not immediately start modifying application code, production databases or external services.

First produce a comprehensive implementation plan based on the actual repository.

Include:

- Current backend assessment.
- Proposed backend architecture.
- Database architecture.
- Authentication architecture.
- Data fetching strategy.
- Mutation strategy.
- Caching strategy.
- Background job strategy.
- Email architecture.
- Security architecture.
- Migration strategy.
- Testing strategy.
- Performance targets.
- Deployment strategy.
- Estimated implementation phases.
- External dependencies.
- Required credentials.
- Potential risks.
- Architectural decisions requiring approval.

Identify exact files and modules that need to be created, modified, replaced or removed.

Wait for implementation approval after presenting the plan.

If the current environment permits documentation changes, prepare the planning documents. Otherwise, provide their proposed contents and file structure.

## 5. Architectural principles

Use a modular monolithic architecture.

The application should remain a single deployable Next.js project with clearly separated internal modules.

Follow:

- KISS.
- YAGNI.
- Separation of concerns.
- Single responsibility.
- Type safety.
- Server-first architecture.
- Centralised business rules.
- Predictable data flow.
- Appropriate database transactions.
- Progressive enhancement.

Avoid:

- Microservices.
- Kubernetes.
- Unnecessary event-driven infrastructure.
- Complex message brokers.
- Excessive abstraction layers.
- Unnecessary dependency injection frameworks.
- Multiple databases storing the same authoritative business records.
- Excessive client-side state management.
- Premature multi-tenant SaaS architecture.

The current product should support one business per deployment.

Preserve a clean path towards future SaaS migration without implementing unnecessary multi-tenancy now.

The current one-artist scheduling model must remain correct. Document the architecture required for future multiple-artist scheduling separately.

## 6. Proposed backend organisation

Evaluate the existing project structure and recommend a clean structure similar to:

```text
src/
├── app/
│   ├── (public)/
│   ├── (admin)/
│   └── api/
├── components/
├── features/
│   ├── dashboard/
│   ├── enquiries/
│   ├── bookings/
│   ├── calendar/
│   ├── customers/
│   ├── services/
│   ├── availability/
│   ├── website/
│   └── settings/
├── server/
│   ├── db/
│   │   ├── schema/
│   │   ├── migrations/
│   │   └── index.ts
│   ├── auth/
│   ├── repositories/
│   ├── services/
│   ├── scheduling/
│   ├── cache/
│   ├── jobs/
│   ├── email/
│   ├── storage/
│   ├── security/
│   └── validation/
├── emails/
├── lib/
├── types/
└── tests/
```

Treat this as a proposed structure, not a mandatory restructuring requirement.

Reuse the existing organisation where it is already appropriate.

Keep business logic independent of UI components.

Keep database credentials and server-only modules inaccessible to client-side bundles.

Avoid creating unnecessary wrappers or empty abstraction layers.

## 7. Neon PostgreSQL integration

Use Neon PostgreSQL as the permanent and authoritative database.

Plan the complete integration using Drizzle ORM or another justified existing ORM.

Include:

- Database connection configuration.
- Appropriate serverless connection handling.
- Connection pooling.
- Type-safe queries.
- Schema definitions.
- Version-controlled migrations.
- Development database.
- Staging database or branch.
- Production database.
- Seed scripts.
- Database constraints.
- Transaction handling.
- Indexing.
- Backup and recovery procedures.

Evaluate the appropriate Neon driver for transactional scheduling operations.

Ensure the selected driver supports the required interactive transactions or an equivalent atomic database operation.

Do not choose a database driver solely because it appears faster if it cannot safely support booking concurrency requirements.

Keep database queries on the server.

Do not expose the database connection string to the browser.

## 8. Complete database schema planning

Inspect the existing data models and prepare a complete relational schema.

Evaluate the need for the following entities:

### Business and authentication

- Business settings.
- Owner account.
- Authentication sessions.
- User preferences.

### Customers

- Customer records.
- Contact information.
- Customer notes.
- Customer preferences where genuinely required.

### Services

- Service definitions.
- Service categories where useful.
- Service prices.
- Service durations.
- Service location compatibility.
- Active and inactive services.

### Enquiries

- Booking enquiries.
- Enquiry service items.
- Enquiry activity.
- Alternative appointment proposals.
- Customer replies.

### Bookings

- Confirmed bookings.
- Booking service snapshots.
- Booking activity.
- Appointment status.
- Appointment location.
- Pricing snapshots.
- Duration snapshots.

### Scheduling

- Working hours.
- Date-specific exceptions.
- Unavailable periods.
- Temporary holds.
- Schedule reservations.
- Travel settings.
- Travel estimates and overrides.

### Website

- Branding.
- Website content.
- Portfolio images.
- Testimonials.
- Contact links.
- Booking policies.
- Published website configuration.

### Notifications and reliability

- In-app notifications.
- Transactional outbox.
- Email delivery records.
- Idempotency records where required.

Do not automatically create a separate table for every possible concept.

Choose the simplest schema that supports reliable business operations.

Document:

- Table relationships.
- Primary keys.
- Foreign keys.
- Unique constraints.
- Check constraints.
- Indexes.
- Nullable fields.
- Deletion behaviour.
- Historical record preservation.

Use integer minor units for currency.

Use appropriate PostgreSQL timestamp types for appointment instants.

Store the business time zone as an IANA time-zone identifier.

Default the Australian demo to Australia/Sydney, AUD and en-AU.

Do not hardcode these values throughout the application.

## 9. Historical booking integrity

Confirmed bookings must preserve historical information.

When a service is edited, renamed, repriced or deactivated, existing bookings must retain their original agreed details.

Snapshot relevant values when confirming bookings:

- Service name.
- Service duration.
- Quantity.
- Agreed price.
- Applicable travel charge.
- Total booking duration.
- Total booking price.

Preserve the distinction between estimated prices, starting prices, custom quotes and agreed prices.

Do not allow service deletion to corrupt existing booking records.

Ensure dashboard statistics are calculated using appropriate historical booking data.

## 10. Authentication and authorisation

Plan secure owner authentication.

Evaluate Better Auth with Neon PostgreSQL and the selected database adapter.

If existing authentication is already secure and compatible with the new stack, explain whether retaining it is preferable.

Required functionality:

- Secure owner login.
- Logout.
- Session management.
- Password reset.
- Secure password storage.
- Session expiration.
- Protected admin routes.
- Protected server actions.
- Protected administrative API routes.

The customer-facing booking website must remain account-free.

Do not introduce unnecessary customer registration.

Do not rely exclusively on middleware or frontend route protection.

Every sensitive server action and route handler must independently verify authentication and authorisation.

Disable unrestricted public owner registration.

Provide a secure initial owner provisioning process.

Protect session cookies and authentication endpoints.

Do not introduce complex role-based permission systems for the current single-owner deployment.

Document future staff access requirements separately.

## 11. Next.js backend architecture

Use the appropriate Next.js mechanisms for each operation.

### Server Components

Prefer Server Components for:

- Dashboard initial data.
- Booking lists.
- Enquiry lists.
- Customer lists.
- Service lists.
- Website content.
- Settings.
- Initial calendar data.

Read directly through server-side services and repositories where appropriate.

Avoid making unnecessary HTTP requests from the Next.js server to its own API endpoints.

### Server Actions

Use Server Actions where appropriate for authenticated mutations:

- Confirm enquiry.
- Decline enquiry.
- Create booking.
- Reschedule booking.
- Cancel booking.
- Complete appointment.
- Update customer.
- Update services.
- Update availability.
- Update travel preferences.
- Publish website changes.

### Route Handlers

Use Route Handlers where appropriate for:

- Public availability requests.
- Public enquiry submission.
- Calendar range fetching.
- Authentication integration.
- Resend webhooks.
- QStash callbacks.
- Secure upload operations.
- External integrations.

Avoid duplicating business logic between Server Actions and Route Handlers.

Both must use the same authoritative domain services.

## 12. Extremely fast data fetching

The entire application should feel responsive during normal operation.

Prepare a complete data fetching strategy.

Prioritise:

- Server-side database reads.
- Parallel independent queries.
- Efficient SQL queries.
- Selecting only required columns.
- Appropriate database indexes.
- Eliminating N+1 queries.
- Range-based calendar fetching.
- Efficient pagination.
- Debounced search.
- Route prefetching where useful.
- Streaming where appropriate.
- Suspense boundaries where beneficial.
- Lightweight client components.
- Predictable loading states.

Avoid:

- Fetching the entire database.
- Loading all historical bookings on every page.
- Sequential requests that could run in parallel.
- Unnecessary client-to-server-to-server requests.
- Repeated requests for unchanged data.
- Excessive polling.
- Unnecessary global loading overlays.
- Large client-side data stores.
- Loading calendar or chart libraries on unrelated routes.

The dashboard should load its essential data efficiently.

Do not block the entire dashboard while a nonessential chart is loading.

Calendar requests should retrieve only the relevant visible date range and any neighbouring appointments required for correct scheduling.

Customer, enquiry and booking searches should remain responsive as records grow.

## 13. Upstash Redis integration

Use Upstash Redis selectively.

Redis is a performance and coordination utility, not the permanent booking database.

Evaluate Redis for:

- Public website content caching.
- Active service catalogue caching.
- Business settings caching.
- Short-lived availability response caching where safe.
- Public enquiry rate limiting.
- Authentication endpoint rate limiting where appropriate.
- Temporary abuse prevention.
- Request deduplication assistance where useful.

Do not cache every database query automatically.

Avoid adding a Redis network request when a direct indexed Neon query is faster.

Do not use Redis as the authoritative source for:

- Confirmed bookings.
- Customer records.
- Financial records.
- Booking history.
- Active reservation correctness.
- Final booking conflict checks.

Do not rely exclusively on Redis distributed locks for booking correctness.

Neon PostgreSQL must remain authoritative.

Define a clear cache key naming convention with appropriate business and environment scoping.

Prevent accidental cache sharing between deployments.

## 14. Cache invalidation strategy

Prepare a complete cache invalidation plan.

For every cached resource, document:

- Cache key.
- Data source.
- Cache duration.
- Invalidation trigger.
- Maximum acceptable staleness.
- Failure behaviour.

When an artist:

- Confirms a booking.
- Creates a manual booking.
- Cancels a booking.
- Reschedules a booking.
- Blocks time.
- Changes working hours.
- Changes travel preferences.
- Changes service duration.
- Updates service pricing.
- Publishes website content.

Invalidate or version the relevant cached data.

Prevent stale availability from being presented as authoritative.

Any public availability cache must be bounded and invalidated when relevant scheduling information changes.

Always perform fresh authoritative database validation before accepting or confirming a booking that requires a reservation.

If Redis is unavailable, normal authorised business operations should fall back to the database where safe.

For abuse-sensitive public endpoints, define an explicit fail-safe rate limiting policy.

Do not silently disable abuse protection during infrastructure failures.

Avoid unnecessary combinations of Next.js caching and Redis caching that create multiple conflicting cache layers.

## 15. Booking and scheduling engine

Preserve and audit the existing scheduling engine.

Create one authoritative scheduling service shared by:

- Public booking availability.
- Customer enquiry validation.
- Manual booking creation.
- Enquiry confirmation.
- Calendar slot selection.
- Rescheduling.
- Temporary holds.
- Availability previews.

The scheduling engine must account for:

- Service duration.
- Multiple service quantities.
- Bridal group bookings.
- Working hours.
- Working days.
- Holidays.
- Unavailable periods.
- Breaks.
- Existing confirmed appointments.
- Active temporary holds.
- Expired holds.
- Travel time.
- Traffic buffers.
- Preparation time.
- Packing time.
- Previous appointment location.
- Following appointment location.
- Early morning bridal bookings.
- Ready-by requirements.
- Booking notice.
- Booking horizon.
- Time-zone conversions.
- Daylight-saving transitions.

Keep complex calculations behind the scenes.

Do not expose unnecessary technical fields to artists or customers.

Ensure studio appointments do not receive unnecessary mobile travel requirements.

Do not treat uncertain travel estimates as verified.

## 16. Transactional booking correctness

Booking correctness is more important than perceived speed.

Design the database transaction strategy to prevent double bookings.

When confirming, creating or rescheduling an appointment:

1. Authenticate and authorise the operation.
2. Validate input.
3. Begin an appropriate database transaction.
4. Acquire the required transaction-scoped scheduling lock.
5. Read the latest relevant reservations and appointments.
6. Remove or deactivate expired holds as required.
7. Recalculate scheduling requirements.
8. Check previous and following appointments.
9. Verify availability.
10. Write the booking and related records.
11. Update affected reservation ranges.
12. Write activity history.
13. Write in-app notification and outbox records where applicable.
14. Commit the transaction.
15. Trigger post-commit cache invalidation and background processing.

Evaluate PostgreSQL range types and exclusion constraints as a second layer of protection.

Use a consistent half-open interval convention for reservation ranges.

Ensure adjacent appointments are permitted only when all required travel and preparation time fits.

Handle concurrency errors gracefully.

Return a friendly message if another operation has taken the requested slot.

Do not perform external email requests inside the database transaction.

Do not hold database locks while waiting for external network services.

## 17. Public availability API

Design a lightweight public availability API.

The customer must be able to select services and see genuine available dates and appointment times.

Availability requests should consider:

- Selected services.
- Service quantities.
- Total duration.
- Appointment location type.
- Relevant location information.
- Requested date range.
- Start time or ready-by requirements.

Return only necessary public information:

- Available dates.
- Available times.
- Limited availability.
- Fully booked dates.
- Unavailable dates.
- Estimated duration.
- Relevant pricing estimates.
- Whether manual artist review is required.

Never expose:

- Customer names.
- Other customer bookings.
- Private notes.
- Internal booking records.
- Private departure addresses.
- Detailed private calendar information.

Apply input validation and rate limiting.

Restrict maximum date ranges and request complexity.

Prevent abusive availability scanning.

Do not return misleading availability for long bridal group bookings.

## 18. Public enquiry submission

Design a secure and efficient public enquiry submission flow.

The customer should submit:

- Selected services.
- Service quantities.
- Appointment location.
- Requested date and time.
- Ready-by time where applicable.
- Name.
- Email.
- Phone.
- Optional notes.
- Optional inspiration photographs.
- Required policy acknowledgement.

Recalculate all important values on the server.

Do not trust client-provided prices, durations or availability results.

Use an idempotency mechanism to prevent duplicate submissions.

Repeated submissions with the same valid request identifier and payload should return the original receipt.

Reject conflicting reuse of an idempotency identifier.

Create or safely match the customer record.

Persist the enquiry and its service items.

Create the owner's in-app notification.

Create transactional email outbox records.

Return the enquiry reference and clear next steps immediately after the database transaction succeeds.

Do not wait for emails to be delivered.

Clearly distinguish an enquiry from a confirmed booking.

Pending enquiries should not permanently reserve appointment time.

## 19. Upstash QStash background processing

Use Upstash QStash for reliable asynchronous tasks.

Primary responsibilities:

- Transactional email processing.
- Email retries.
- Outbox processing.
- Appointment reminders if approved.
- Other genuinely necessary deferred operations.

Do not introduce background jobs for ordinary database reads or simple synchronous operations.

Use the transactional outbox pattern.

When a business event occurs, save the relevant outbox record in the same database transaction as the business change.

After commit, attempt to dispatch the job to QStash.

If dispatch fails, the outbox record must remain recoverable.

Provide a lightweight scheduled recovery mechanism for undispatched or failed outbox records.

Verify QStash callback signatures.

Protect background job endpoints.

Use bounded retries and appropriate backoff.

Make consumers idempotent.

Prevent duplicate email delivery as far as the provider and system architecture allow.

Account for the possibility that an email provider accepts a message but the application fails before recording the result.

Use provider-supported idempotency where appropriate.

Do not claim exactly-once email delivery without evidence.

## 20. Resend email integration

Implement a complete transactional email architecture using Resend and React Email.

Email sending must be asynchronous.

The application should remain responsive even when the email provider is slow or temporarily unavailable.

Create professional branded email templates using the business's existing website branding.

Support both owner and customer notifications.

### Required email events

New booking enquiry:

- Owner receives a new enquiry notification.
- Customer receives an enquiry acknowledgement.

Booking confirmed:

- Owner receives booking confirmation.
- Customer receives booking confirmation.

Booking rescheduled:

- Owner receives updated booking details.
- Customer receives updated booking details.

Booking cancelled:

- Owner receives cancellation confirmation.
- Customer receives cancellation confirmation.

Alternative appointment proposed:

- Customer receives the proposed date and time.
- Owner can see the proposal in the application.

Enquiry declined:

- Customer receives a polite notification.

Additional information requested:

- Customer receives the artist's request.

Manual booking created:

- Owner receives confirmation.
- Customer receives confirmation when the artist chooses to notify them and a valid email address is available.

Password reset:

- Owner receives a secure password reset email.

Avoid unnecessary duplicate emails for internal actions that do not benefit either party.

## 21. Customer booking confirmation email

Design a premium, mobile-friendly booking confirmation email.

Include:

- Business logo.
- Business name.
- Customer name.
- Booking reference.
- Confirmation status.
- Appointment date.
- Appointment time.
- Selected services.
- Appointment location.
- Ready-by time where relevant.
- Agreed booking price where available.
- Relevant preparation instructions.
- Contact information.
- Booking policies where appropriate.

Do not include internal notes or private artist information.

Use the configured business time zone.

Use accurate pricing terminology.

Do not describe an unpaid appointment as paid.

Include plain-text alternatives for accessibility and email compatibility.

Avoid excessive decoration.

## 22. Owner booking notification email

Create a concise, operationally useful email for the artist.

Include:

- Customer name.
- Customer contact details.
- Booking or enquiry reference.
- Requested or confirmed services.
- Appointment date.
- Appointment time.
- Appointment location.
- Ready-by time.
- Estimated or agreed price.
- Relevant travel requirements.
- Link to open the corresponding record in the private dashboard.

Require authentication when opening administrative links.

Avoid unnecessary sensitive information in email subjects.

The email should help the artist understand the request immediately.

## 23. Email delivery reliability

Plan the complete email delivery lifecycle.

Track:

- Pending.
- Queued.
- Accepted by provider.
- Delivered where confirmed by provider events.
- Failed.
- Bounced.
- Complained.

Store provider message identifiers.

Verify Resend webhook signatures.

Handle duplicate and out-of-order webhook events.

Do not mark an email as delivered simply because the API accepted it.

Allow failed transactional emails to be retried safely.

Avoid repeated sending to permanently bounced or suppressed addresses.

Do not roll back a successfully confirmed booking because email delivery fails.

Show a simple notification to the owner if an important customer email could not be delivered.

Do not expose technical email delivery dashboards to ordinary users unless necessary.

## 24. Email domain configuration

Document the complete Resend production setup.

Include:

- Verified sending domain.
- Required DNS records.
- SPF.
- DKIM.
- Appropriate DMARC configuration.
- Sender address.
- Reply-to address.
- Owner notification address.
- Environment-specific email configuration.

Use the artist's verified business identity where possible.

Do not send real customer emails from development or demo environments.

Provide a safe email preview or test-recipient mechanism.

Clearly distinguish test emails from production emails.

## 25. In-app notifications

Connect in-app notifications to actual business events.

Required events include:

- New enquiry.
- Customer reply.
- Booking confirmation.
- Booking rescheduling.
- Booking cancellation.
- Important email delivery failure.
- Scheduling issue requiring attention.

Provide:

- Unread notification count.
- Mark as read.
- Mark all as read.
- Link to the relevant record.

Keep notifications simple.

Avoid creating excessive notifications for actions the artist just performed.

Evaluate lightweight polling, refresh-on-focus or targeted revalidation before introducing WebSockets or realtime infrastructure.

Do not introduce a realtime service unless the business requirements justify it.

## 26. Fast and responsive mutations

The application should provide immediate visual feedback when users perform actions.

Plan appropriate use of:

- Pending button states.
- React transitions.
- Targeted optimistic updates.
- Immediate form feedback.
- Skeleton loading.
- Targeted route revalidation.
- Local interaction state.

Use optimistic updates only when safe.

Do not display a booking as confirmed before the authoritative database transaction succeeds.

Do not display a false success state while scheduling validation is pending.

For safe reversible operations, optimistic updates may improve perceived responsiveness.

Handle rollback when an optimistic operation fails.

Prevent repeated clicks from creating duplicate records.

Avoid refreshing the entire application after every mutation.

Refresh only affected data and views.

## 27. Dashboard backend

Connect every dashboard metric to real database records.

Remove hardcoded business statistics.

Support simple date ranges:

- Today.
- This week.
- This month.

Calculate:

- New enquiries requiring attention.
- Total bookings.
- Upcoming appointments.
- Completed appointments.
- Cancelled appointments where useful.
- Booked revenue.
- Today's schedule.
- Upcoming schedule.
- Recent enquiries.

Use efficient aggregate queries.

Ensure the date ranges use the configured business time zone.

Exclude cancelled appointments from booked revenue.

Do not represent unpaid bookings as received revenue.

Handle custom quotes and unknown prices correctly.

Use actual revenue terminology only when supported by real payment records.

Avoid adding a complicated accounting or analytics system.

The dashboard should help the artist understand her business immediately.

## 28. Calendar backend

Connect the existing ReUI calendar to the production backend.

Support:

- Day view.
- Week view.
- Month view.
- Date navigation.
- Booking events.
- Pending enquiries where enabled.
- Reserved travel and preparation.
- Unavailable periods.
- Temporary holds.
- Calendar slot selection.
- Manual booking creation.
- Rescheduling.

Fetch events by visible date range.

Return a lightweight calendar event representation.

Do not fetch complete customer records for every calendar event.

Load additional appointment details when the artist opens an event.

Preserve accurate reservation intervals even when technical scheduling blocks are visually grouped.

Ensure the calendar reflects successful booking mutations without unnecessary full-page reloads.

## 29. Customer management backend

Implement reliable customer creation and retrieval.

Support:

- Customer contact details.
- Booking history.
- Upcoming appointments.
- Customer notes.
- Customer search.
- Manual customer creation.
- Customer editing.

Normalise email addresses and phone numbers appropriately.

Detect potential duplicate customers.

Do not automatically merge contradictory customer records.

Flag ambiguous matches for artist review.

Preserve customer history.

Avoid unnecessary enterprise CRM functionality.

## 30. Website management backend

Connect the configurable website to persistent production data.

Support:

- Business name.
- Logo.
- Brand colours.
- Homepage content.
- About content.
- Portfolio.
- Testimonials.
- Contact information.
- Social links.
- Booking policies.
- Service catalogue.

Maintain a clear distinction between draft and published content where supported by the existing product.

Publish changes atomically where appropriate.

Invalidate relevant public website caches after publication.

Ensure service edits appear consistently on the public website and booking form.

Preserve historical confirmed booking snapshots.

Public website content should be highly cacheable where safe.

Do not introduce a complicated website builder.

## 31. File storage architecture

Neon PostgreSQL should store media metadata, not large image binaries.

Evaluate Vercel Blob or an appropriate secure object storage provider.

Support:

- Business logos.
- Public portfolio photographs.
- Optional private customer inspiration photographs.

Separate public media from private customer media.

Ensure private inspiration images require authorised access.

Do not expose private images through permanent public URLs.

Use appropriately scoped upload permissions.

Validate:

- File size.
- File type.
- Actual file content.
- Upload authorisation.
- Maximum number of files.

Optimise public images for web delivery.

Define cleanup procedures for abandoned uploads and deleted media.

Do not store uploaded image binaries in Redis.

Do not introduce unnecessary media infrastructure.

## 32. Security architecture

Perform a complete backend security review.

Protect against:

- Unauthorised admin access.
- SQL injection.
- Cross-site scripting.
- Cross-site request forgery.
- Insecure direct object references.
- Broken access control.
- Public endpoint abuse.
- Brute-force login attempts.
- Malicious uploads.
- Duplicate submissions.
- Sensitive information leakage.
- Webhook impersonation.
- Unsafe redirects.

Validate all untrusted inputs on the server.

Use parameterised database queries.

Restrict sensitive server modules to the server environment.

Apply least-privilege database access where practical.

If migrating from Supabase, explicitly replace or preserve the security guarantees previously provided by Supabase RLS and storage policies.

Do not assume Neon automatically provides equivalent application-level authorisation.

Never expose:

- Database connection strings.
- Redis tokens.
- Resend API keys.
- QStash signing keys.
- Authentication secrets.
- Storage credentials.
- Private customer information.

Review appropriate security headers and content security policies.

Avoid logging sensitive customer information.

Document data retention and deletion procedures.

## 33. Rate limiting

Use Upstash Redis for appropriate rate limiting.

Protect:

- Public availability requests.
- Public enquiry submission.
- Login attempts.
- Password reset requests.
- Public uploads.
- Other abuse-sensitive endpoints.

Choose limits based on realistic usage patterns.

Do not unnecessarily rate-limit ordinary legitimate business operations.

Return understandable error messages.

Consider shared networks and avoid relying exclusively on IP addresses where inappropriate.

Define safe behaviour when Redis is unavailable.

Document rate limit configurations.

## 34. Environment configuration

Prepare a validated environment configuration strategy.

Evaluate required variables such as:

```env
DATABASE_URL=
DATABASE_URL_UNPOOLED=

BETTER_AUTH_SECRET=
BETTER_AUTH_URL=

UPSTASH_REDIS_REST_URL=
UPSTASH_REDIS_REST_TOKEN=

QSTASH_URL=
QSTASH_TOKEN=
QSTASH_CURRENT_SIGNING_KEY=
QSTASH_NEXT_SIGNING_KEY=

RESEND_API_KEY=
EMAIL_FROM=
EMAIL_REPLY_TO=

BLOB_READ_WRITE_TOKEN=

APP_URL=
```

Verify the exact variable names against the selected libraries and deployment configuration.

Do not add variables that are not required.

Create a documented `.env.example` containing placeholders only.

Validate required environment variables.

Separate development, staging and production environments.

Never commit actual credentials.

Do not require production credentials merely to inspect or plan the application.

## 35. Migration from existing backend and demo persistence

Inspect all existing IndexedDB, localStorage, mock repositories and Supabase integrations.

Prepare a safe migration plan.

Determine:

- Which data structures already exist.
- Which business logic can be reused.
- Which repositories need replacement.
- Which frontend components need new data connections.
- Which authentication components need migration.
- Which data needs transformation.
- Which dependencies can be removed.

Preserve the approved user interface.

Do not maintain two authoritative production databases.

Neon should become the production source of truth.

Keep demo mode isolated if it remains useful for customer demonstrations.

Never mix fictional demo records with production customer records.

Do not delete existing data without explicit approval.

Prepare export, migration, validation and rollback procedures where existing real data is present.

Remove obsolete Supabase dependencies only after confirming the replacement functionality works correctly.

## 36. Performance architecture

The application must be lightweight and extremely responsive.

Optimise:

- Database query latency.
- Server execution time.
- Network round trips.
- Cold starts.
- Database connection overhead.
- Redis access.
- JavaScript bundle size.
- Server rendering.
- Client hydration.
- Image delivery.
- Calendar event loading.
- Search responsiveness.
- Background email processing.

Choose compatible deployment and database regions that minimise latency for Australian customers.

Evaluate Neon compute configuration and cold-start behaviour.

Evaluate the location of Upstash services.

Avoid unnecessary cross-region requests.

Do not promise zero latency.

Measure real performance under realistic conditions.

## 37. Performance acceptance targets

Use the following as initial engineering targets, not fabricated guarantees.

Under representative warm production-like conditions:

- Immediate local interaction feedback within approximately 100 ms.
- Typical indexed database reads within approximately 100 ms.
- Common cached server reads within approximately 150 ms.
- Common authenticated data requests within approximately 300 ms.
- Typical booking mutations within approximately 500 ms.
- Complex booking confirmation within approximately 1 second where practical.
- Public availability requests within approximately 500 ms where practical.
- Public enquiry submission within approximately 1 second where practical.

Email delivery must not be included in the synchronous booking response time.

Measure p50 and p95 latency.

Measure cold starts separately.

Include network latency and realistic geographic conditions when testing user-facing response times.

Investigate missed targets rather than hiding slow requests.

Do not sacrifice booking correctness, security or data integrity to achieve performance targets.

## 38. Observability and error handling

Introduce lightweight production observability.

Track important operational events:

- Database failures.
- Booking confirmation failures.
- Scheduling conflicts.
- Public submission failures.
- Authentication failures.
- Background job failures.
- Email delivery failures.
- Unexpected server errors.
- Slow database queries.
- Slow API requests.

Use structured logs.

Include correlation identifiers where useful.

Do not log passwords, tokens, private photographs or unnecessary personal information.

Evaluate existing hosting observability tools before adding paid monitoring services.

Provide friendly error messages to users.

Preserve form data during recoverable errors.

Ensure failed background jobs remain recoverable.

Avoid introducing a complex monitoring platform into a small business application.

## 39. Database performance and scalability

Review indexes based on actual query patterns.

Evaluate indexes for:

- Booking appointment dates.
- Booking statuses.
- Customer identifiers.
- Normalised contact information.
- Enquiry creation dates.
- Enquiry statuses.
- Reservation ranges.
- Active holds.
- Notification unread status.
- Pending outbox records.

Use EXPLAIN ANALYZE where appropriate in safe test environments.

Avoid excessive indexing.

Test realistic data volumes, including:

- 100 bookings.
- 1,000 bookings.
- 10,000 bookings.
- Larger historical customer datasets where relevant.

Ensure calendar queries do not become slower merely because historical bookings accumulate.

Use pagination and bounded queries.

Do not introduce database sharding or read replicas without a demonstrated need.

## 40. Testing strategy

Prepare a complete testing strategy.

### Unit tests

Cover:

- Service quantity calculations.
- Bridal group totals.
- Price calculations.
- Starting prices.
- Custom quotes.
- Ready-by scheduling.
- Working hours.
- Travel calculations.
- Preparation and packing.
- Time-zone conversions.
- Daylight-saving transitions.
- Dashboard statistics.

### Integration tests

Cover:

- Neon database repositories.
- Authentication.
- Booking transactions.
- Enquiry creation.
- Customer matching.
- Cache invalidation.
- Outbox creation.
- QStash processing.
- Resend integration.
- Website publishing.
- Private media access.

### Concurrency tests

Cover:

- Simultaneous conflicting booking confirmations.
- Concurrent manual bookings.
- Rescheduling into occupied time.
- Hold expiration during confirmation.
- Duplicate enquiry submissions.
- Concurrent cancellation and booking creation.

Verify that conflicting confirmed bookings cannot both succeed.

### Failure recovery tests

Cover:

- Redis unavailable.
- Neon temporarily unavailable.
- QStash dispatch failure.
- Resend API failure.
- Duplicate webhook delivery.
- Background job retries.
- Expired authentication.
- Failed file uploads.

### Browser tests

Cover complete customer and owner workflows using the actual application.

Do not rely exclusively on mocked frontend tests.

## 41. Complete end-to-end workflows

Verify the following production-like workflows.

### Customer enquiry

1. Customer opens the website.
2. Selects services.
3. Selects appointment location.
4. Views available dates and times.
5. Enters contact information.
6. Submits enquiry.
7. Receives a booking enquiry reference.
8. Owner sees the enquiry.
9. Owner and customer receive appropriate emails.

### Owner confirmation

1. Owner opens an enquiry.
2. Reviews appointment details.
3. Confirms the booking.
4. Scheduling engine verifies availability.
5. Database transaction succeeds.
6. Calendar updates.
7. Dashboard updates.
8. Customer history updates.
9. Owner and customer confirmation emails are queued.
10. Email delivery proceeds independently.

### Manual booking

1. Owner selects a calendar slot.
2. Selects a customer.
3. Selects services.
4. Confirms location and timing.
5. System calculates price and duration.
6. Booking is saved.
7. Calendar and dashboard update.

### Rescheduling and cancellation

Verify correct schedule recalculation, reservation updates, dashboard statistics, customer history and email notifications.

### Website publishing

Verify branding, service changes, portfolio uploads and public website cache invalidation.

## 42. Deployment architecture

Prepare a complete Vercel deployment plan.

Include:

- Environment variables.
- Production database configuration.
- Neon connection configuration.
- Database migration process.
- Upstash Redis configuration.
- QStash callback configuration.
- Resend sending domain.
- Resend webhooks.
- Media storage.
- Authentication URLs.
- HTTPS.
- Custom domain.
- Preview deployments.
- Staging environments.
- Production release procedure.
- Rollback strategy.

Do not run destructive database migrations automatically during application startup.

Use a controlled migration process.

Ensure preview deployments cannot accidentally access or modify production customer records.

Document hosting and service plan limitations.

Verify actual provider limits and pricing before recommending production subscriptions.

## 43. Backup and recovery

Prepare a practical backup and disaster recovery plan.

Include:

- Neon backup and restore capabilities.
- Available point-in-time recovery based on the selected plan.
- Database migration rollback strategy.
- Customer data export.
- Booking data export.
- Media recovery considerations.
- Environment configuration recovery.
- Restore verification.

Redis should not contain irreplaceable business records.

QStash jobs must be recoverable through the persistent outbox where appropriate.

Do not treat untested backups as verified recovery capability.

## 44. Cost and infrastructure simplicity

This application will initially be sold as individual business installations.

Keep recurring infrastructure costs reasonable.

Evaluate:

- Vercel usage.
- Neon compute and storage.
- Upstash Redis requests.
- QStash messages.
- Resend email volume.
- Media storage.
- Data transfer.

Estimate costs for representative small and medium-sized businesses.

Consider:

- 100 bookings per month.
- 500 bookings per month.
- 1,000 bookings per month.

Include enquiries, availability requests, dashboard usage and email volume.

Do not assume free-tier services are appropriate for commercial production.

Verify commercial usage restrictions and current plan limits.

Avoid unnecessary paid infrastructure.

## 45. Implementation phases

Prepare a structured implementation roadmap.

### Phase 1: Existing system inspection

- Review the complete repository.
- Identify backend gaps.
- Audit existing scheduling logic.
- Identify migration requirements.
- Finalise architecture decisions.

### Phase 2: Database foundation

- Configure Neon.
- Implement database schema.
- Implement migrations.
- Implement database repositories.
- Prepare seed data.
- Establish database constraints.

### Phase 3: Authentication and security

- Implement or migrate owner authentication.
- Protect administrative operations.
- Implement server-side validation.
- Establish environment security.

### Phase 4: Core business backend

- Services.
- Customers.
- Availability.
- Travel preferences.
- Enquiries.
- Bookings.
- Scheduling.
- Transactional conflict prevention.

### Phase 5: Frontend integration

- Dashboard.
- Calendar.
- Enquiries.
- Bookings.
- Customers.
- Services.
- Availability.
- Website.
- Settings.

Replace demo-only persistence with production data connections.

### Phase 6: Redis and performance

- Rate limiting.
- Selective caching.
- Cache invalidation.
- Efficient data fetching.
- Query optimisation.

### Phase 7: Email and background processing

- Transactional outbox.
- QStash.
- Resend.
- React Email templates.
- Owner notifications.
- Customer notifications.
- Retry and recovery mechanisms.
- Webhooks.

### Phase 8: Website and media

- Website persistence.
- Publishing.
- Portfolio uploads.
- Private customer media.
- Public website caching.

### Phase 9: Testing and verification

- Unit tests.
- Integration tests.
- Concurrency tests.
- Security tests.
- Browser tests.
- Performance measurements.

### Phase 10: Production deployment

- Staging verification.
- Production configuration.
- Domain configuration.
- Email verification.
- Backup verification.
- Final release assessment.

Explain dependencies between phases.

Identify tasks that can safely run in parallel.

Do not sacrifice architectural correctness to complete phases faster.

## 46. Required planning documentation

Prepare the following documents inside the existing docs directory.

```text
docs/
└── backend/
    ├── BACKEND_IMPLEMENTATION_PLAN.md
    ├── BACKEND_ARCHITECTURE.md
    ├── DATABASE_SCHEMA.md
    ├── AUTHENTICATION_SECURITY.md
    ├── API_AND_SERVER_ACTIONS.md
    ├── BOOKING_TRANSACTION_DESIGN.md
    ├── DATA_FETCHING_AND_CACHING.md
    ├── EMAIL_AND_BACKGROUND_JOBS.md
    ├── MIGRATION_PLAN.md
    ├── PERFORMANCE_PLAN.md
    ├── TESTING_PLAN.md
    ├── DEPLOYMENT_GUIDE.md
    └── PRODUCTION_READINESS.md
```

Avoid duplicating existing documentation unnecessarily.

Update existing documents where appropriate.

Preserve MASTER.md.

Maintain DEVELOPMENT_PROGRESS.md throughout implementation.

## 47. Final planning deliverables

At the end of the planning stage, present:

1. Executive summary.
2. Current backend assessment.
3. Recommended architecture.
4. Technology decisions and justification.
5. Database entity relationship diagram.
6. Booking transaction sequence diagram.
7. Public availability data flow.
8. Authentication data flow.
9. Email delivery sequence diagram.
10. Cache invalidation matrix.
11. API and Server Action inventory.
12. Exact implementation file structure.
13. Existing files requiring changes.
14. Migration strategy.
15. Performance strategy.
16. Security strategy.
17. Testing strategy.
18. Required external credentials.
19. Infrastructure cost considerations.
20. Implementation phases.
21. Risks and limitations.
22. Recommendations requiring approval.

For every major architectural decision, explain:

- Why it is necessary.
- What problem it solves.
- Whether a simpler alternative exists.
- How it affects performance.
- How it affects maintenance.
- How it affects reliability.

## 48. Final product requirements

The backend must make the existing application feel:

- Extremely fast.
- Lightweight.
- Reliable.
- Secure.
- Responsive.
- Simple.
- Professional.
- Production-ready when verified.

The artist should never need to understand databases, caching, queues, transactions or background jobs.

When the artist creates a booking, the system should handle all complex calculations automatically.

When a customer submits an enquiry, the system should respond quickly and reliably.

When a booking is confirmed, both the artist and customer should receive appropriate confirmation emails without blocking the application.

Do not introduce unnecessary management pages, technical settings or complicated workflows.

Preserve the existing approved UI/UX.

Preserve the existing shadcn design system.

Preserve the ReUI calendar.

Keep the frontend simple and the backend intelligent.

Build the simplest reliable production architecture that meets the actual requirements.

Begin by inspecting the entire existing application and producing the complete backend implementation plan.

Do not start implementation until the plan has been reviewed and approved.