# Backend deployment and recovery

## First setup

Set the pooled Neon URL in `DATABASE_URL`. The optional `DATABASE_URL_UNPOOLED` overrides it for migration and owner provisioning commands. Use `pnpm db:migrate` on a fresh branch. It applies and tracks the SQL files in `database/migrations`. If this database already has the first two migrations applied manually, verify its schema against both files and apply only `003_owner_auth_and_media.sql` in a staging branch before recording the existing migration history. Keep separate migration and least-privilege runtime credentials. Verify schema grants and row-level policies for the deployment role.

Set `APP_ORIGIN` to the exact HTTPS origin and `BETTER_AUTH_SECRET` to at least 32 random characters. Run `pnpm owner:create owner@example.com` in an interactive terminal. New studio registrations are disabled. Create a **private** Vercel Blob store and supply `BLOB_READ_WRITE_TOKEN`. Normalise any copied images to the existing object keys under `studio-portfolio/` and `studio-inspiration/`. Link Vercel preview and production to separate credentials and data.

## Resend and QStash

Set `RESEND_API_KEY` and `EMAIL_FROM` using your verified sending domain. For example, if the verified domain is `mail.example.com`, set `EMAIL_FROM="Lumière Bridal <bookings@mail.example.com>"`. The application uses this sender for booking messages and password resets.

In Resend, create a webhook with the public HTTPS application origin plus `/api/jobs/delivery`. Subscribe to `email.sent`, `email.delivered`, `email.delivery_delayed`, `email.bounced`, `email.complained` and `email.failed`. Open that webhook’s details and set `RESEND_WEBHOOK_SECRET` to its Signing Secret. Staging and production each use their own endpoint and secret. The handler verifies the original request body and the three Svix signature headers. [Resend webhook verification](https://resend.com/docs/webhooks/verify-webhooks-requests) · [Verified domains](https://resend.com/docs/dashboard/domains/introduction)

Set `QSTASH_TOKEN`, `QSTASH_CURRENT_SIGNING_KEY` and `QSTASH_NEXT_SIGNING_KEY`. Schedule `POST /api/jobs/recover` every five minutes to requeue due mail and remove abandoned image uploads. Worker deliveries use `POST /api/jobs/email`. Redis credentials are optional because the public and authentication limiter has a durable PostgreSQL fallback.

## Existing deployment cutover

Before moving live data, use a read-only inventory to count the existing customers, bookings, owner accounts and media. Export the original database and object buckets. Rehearse on an isolated branch. Import business records with their existing IDs, service snapshots, UTC timestamps and image references. Copy media to the private Blob store under the two existing namespaces. Match checksums and object counts, then verify public and private application routes. Provision the owner against their existing mapped UUID and require a new password. Existing passwords and sessions are outside the transfer.

Freeze writes before the final export. Reconcile counts, references, active holds, reservation constraints and media before switching traffic. Keep the original deployment and backups for rollback. Reconcile any records written after cutover before switching back. Preserve the historical provider migration under `supabase/migrations` for recovery reference.

## Hosted verification

Verify production-domain sign-in, reset email, authenticated media access, hosted scheduling concurrency, the signed QStash and Resend flows, and database and media restore before cutover. The existing authenticated Neon workspace endpoint still serves the overview, calendar and record editors. Use the existing performance report as a baseline for those routes. [Performance measurements](PERFORMANCE_PLAN.md)
