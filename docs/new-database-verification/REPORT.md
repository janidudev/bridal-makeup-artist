# New Neon database setup (ap-southeast-1) — status

Database: Neon PostgreSQL 18.7, **ap-southeast-1 (Singapore)**, db `neondb`, pooled + unpooled endpoints, TLS required. Was empty (no tables) before migration.
Migrations 001–008 applied (checksummed, ordered). 3 schemas/24 tables, 56 indexes, 22 RLS-enabled tables, reservations exclusion constraint present.
Seeds: business row (settings, 7-day working hours, website defaults), 19 services (LKR, currency set to LKR), synthetic test data (12 customers, 5 enquiries, 6 bookings; ids `syn-*`, e-mails `@example.invalid`) + 1 synthetic public enquiry. All idempotent (re-run adds 0).
Owner account: NOT created yet (needs hidden password): `pnpm owner:create janidudev@gmail.com`.
Verification instance: clean checkout of main (2af8684) at `bridal-main-newdb`, production build, http://127.0.0.1:3200 (e-mail/queue providers blanked).
Database latency from this machine (p50): new connection + first query 326 ms, warm `select 1` 40–43 ms, parameterised query 84 ms (2 round trips with prepare:false). Raw data: public-and-db.json.
Public site: 6 pages 200 OK; services page lists LKR catalogue; enquiry wizard submit OK (2.4 s); Web Vitals rows stored (40).
Default timezone in settings is Australia/Sydney — change in Settings if the studio is in Sri Lanka (Asia/Colombo).
