# Neon provider migration

Production routes now use Neon for studio records and Better Auth for owner sessions. The existing portfolio, scheduling and customer booking routes use the same layouts. Vercel Blob stores images in a private store with distinct portfolio and inspiration namespaces. Public image delivery requires a published record. Private image delivery requires owner authorization. Images are decoded, bounded and converted to WebP before upload, with scheduled cleanup for abandoned managed objects.

| Changed area | Location |
| --- | --- |
| Database, owner sessions and configuration | `src/lib/backend`, `database/migrations`, `scripts` |
| Auth and media endpoints | `src/app/api/auth`, `src/app/api/media`, `src/proxy.ts` |
| Resend and QStash | `src/lib/studio/delivery.ts`, `src/lib/studio/email-template.tsx`, `src/app/api/jobs` |
| Env and dependency cleanup | `.env.example`, `package.json`, `pnpm-lock.yaml` |

The runtime and lockfile no longer reference `@supabase/ssr` or `@supabase/supabase-js`. The historical migration SQL is retained for backup and recovery reference. Both the original scheduling integration tests and new auth tests use local PostgreSQL-compatible databases.

## Environment and cutover

The ignored local `.env` retains the configured Redis credentials, Resend API key and From address. The app origin was set to localhost and a new Better Auth secret was generated locally. The Neon URL, Vercel Blob token, three QStash credentials and Resend webhook signing secret still require real values. The public webhook URL depends on the deployed HTTPS origin. See the [deployment and recovery guide](DEPLOYMENT_GUIDE.md) for the exact variable names and a data and media transfer procedure.

No source production connection was configured in this workspace. Existing accounts, customer records and media could not be inventoried here. Data and media copy, reconciliation, provider delivery and production cutover require staging verification. The local migration runner applied the schema and safely repeated a second run.

## Verification

Local tests covered secure session cookies, disabled owner registration, password reset through a mocked Resend sender, one-time reset tokens, session revocation, logout, signed webhook verification and rejection of modified bodies. Scheduling tests exercised the existing database constraints and public booking flows. The authenticated workspace snapshot still reads from Neon for the overview, calendar and record editors. No hosted performance result is available for this migration. [Prior local baseline](PERFORMANCE_PLAN.md)

ESLint, TypeScript, the production build, 25 unit and integration tests, and 30 Playwright checks passed. The browser suite used the fictional demo and local fixtures. Hosted Resend delivery and the configured webhook endpoint still require live verification.
