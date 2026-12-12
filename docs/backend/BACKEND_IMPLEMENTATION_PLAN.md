# Production backend implementation plan

Use Next.js, Neon, Drizzle, Better Auth, TanStack Query, Upstash Redis, QStash, Resend, React Email and Vercel Blob. Preserve the existing interface and account-free enquiry flow. Keep IndexedDB isolated to demo mode.

| Phase | Exit check |
| --- | --- |
| Baseline | Record build and browser measurements, provider decisions and open configuration requirements |
| Database | Verify a standalone Neon-compatible schema, migrate without changing IDs or historical snapshots, and rehearse a restore |
| Reads and commands | Migrate public reads and each admin feature to scoped APIs, then remove production workspace fetches after the last consumer moves |
| Delivery | Verify committed outbox jobs, signed callbacks, retries and recovery without delaying booking responses |
| Release | Re-run desktop and mobile workflows, permissions, concurrency, performance and restore checks on staging |

Use Sydney for application compute, PostgreSQL and Redis when provisioning. Compare warm and cold p50 and p95, request counts, bytes and route JavaScript size with prior measurements. Keep a record of local and hosted checks separately in [Development progress](../DEVELOPMENT_PROGRESS.md).

## Authentication and storage

Better Auth runs in the existing app with credentials and sessions in Neon through Drizzle. Owner provisioning is operator-only. Use Resend for password resets and require existing owners to re-enrol with a new password. [Better Auth email and password](https://better-auth.com/docs/authentication/email-password)

Vercel Blob holds media under distinct namespaces in a private store. The existing media route checks current publication or owner authorisation before serving a file. Copy existing objects and reconcile checksums and URLs before cutover. [Vercel Blob private storage](https://vercel.com/docs/vercel-blob/private-storage)

## Query inventory

| Query family | Freshness | Invalidate on |
| --- | --- | --- |
| Dashboard and shell | 30 s | Appointment, enquiry or relevant settings changes |
| Calendar, bookings, enquiries and notifications | 20 s | Affected range or record, holds, reservations and notification updates |
| Customers, history and search | 60 s | Contact, linked appointment or enquiry changes |
| Services, website and settings | 5 min | Relevant service, publication or settings changes |
| Public availability | 3 s | Schedule and service changes, with fresh validation on submission |

Use request-scoped server hydration, session-scoped browser caches and cancellation for superseded reads. Poll only the notification summary every 30 seconds while an admin tab is visible and online. Compare revision counters and invalidate affected query families. Keep production data off persistent browser storage. Use server-side commands for schedule mutations.

## Release gates

Use one authoritative business database at a time. Verify owner sign-in and recovery, private media, conflicting concurrent reservations, transactional job recovery, actual email delivery and backups on staging. Retain a reconciled export before cutover. Scope all local fixture changes to disposable data.
