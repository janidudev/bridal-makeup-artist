# Backend implementation report

## Status

The staged Neon adapter runs in `BOOKING_MODE=neon`. Demo and legacy deployments retain their existing entry points. Production cutover is pending.

| Area | Implemented locally | Release dependency |
| --- | --- | --- |
| Database | Standalone studio schema, transaction lock and reservation exclusion, indexed contact normalisation, scoped public quote and enquiry persistence | Hosted Neon roles, migration reconciliation, concurrent writes on the hosted instance and restore rehearsal |
| Resource APIs | Server pagination, filtering and sorting for enquiries, bookings, customers and services. Scoped shell, search, configuration, notifications, public catalogue and media lookup | Range-based admin calendar, overview aggregates and remaining record editors and writes still require migration off `/api/workspace` |
| TanStack Query | Request-scoped hydration, bounded list queries, public availability cancellation, auth-scoped admin keys, cross-tab invalidation, notification polling and optimistic read status | Verify full authenticated workflows, cache transitions and notification timing on staging |
| Email and jobs | Transactional outbox, signed QStash job routes, lease and retry handling, idempotent Resend calls and webhook records | Provision the recovery schedule, verify signatures with live providers and confirm sender authentication and delivery |
| Security | Owner checks and origin enforcement on private APIs, no-store private responses, private media lookup and durable fallback for public rate limiting | Test actual owner recovery, access revocation, storage policies and least-privilege Neon credentials |

The public local production-build smoke check used Chromium at 390 px and a disposable PostgreSQL-compatible database in Neon mode. It rendered the initial booking page on the server with zero immediate browser catalogue requests, excluded the private departure address from HTML, returned a successful quote and idempotent enquiry receipt, wrote two email outbox records and denied the anonymous notification-summary request. It did not contact external providers.

The authenticated local fixture opened Enquiries and Settings using a simulated owner identity provider. Settings rendered with no immediate browser configuration request. Enquiries used one browser request for its bounded list. Both screens avoided the workspace endpoint. Production provider verification remains a separate release gate.

The production build, ESLint, TypeScript, 23 unit and local integration tests and 30 Playwright tests passed. The browser suite covers the existing demo workflow and a mocked request failure and retry. The database suite covers migration, scoped data, an idempotent receipt, notification reads, configuration version conflicts and email recovery using provider test doubles. It restored a local database archive into a separate database and reconciled the enquiry, customer reference and outbox records. Hosted database and media restore remain pending.

## Costs and operations

No infrastructure was provisioned or charged for this implementation. For budgeting, estimate Sydney compute and transfer, Neon compute and restore retention, the existing Supabase subscription and media egress, Redis rate-limit operations, QStash dispatches and retries, and Resend email traffic. A six-hour visible admin session across 22 working days yields approximately 15,840 notification checks per month. One hundred enquiries and 60 confirmations yield approximately 320 transactional messages before other events and retries. These are usage scenarios for costing and should be replaced by actual pilot observations. [Sydney infrastructure pricing](https://vercel.com/docs/pricing/regional-pricing/syd1) · [Supabase pricing](https://supabase.com/pricing) · [QStash pricing](https://upstash.com/pricing/qstash) · [Resend pricing](https://resend.com/pricing)

Keep account and database access separate, alert on sustained job backlog, and reconcile ambiguous sends before retries. Verify backup restoration and private media access using an isolated environment. [Configuration and recovery](DEPLOYMENT_GUIDE.md) · [Local performance measurements](PERFORMANCE_PLAN.md)
