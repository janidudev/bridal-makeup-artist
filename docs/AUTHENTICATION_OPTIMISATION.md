# Authentication experience and performance

Implemented 13 December 2026. Local production build, isolated PostgreSQL 19 database with 1,000 fictional historical bookings. External mail, Redis and production databases were not used for the rehearsal.

## Findings and changes

The original sign-in used a native form and HTTP redirect. The UI had no submission feedback, no duplicate-submit guard, and no inline error recovery. The new client form requests JSON once, receives the HttpOnly session cookie, clears previous private queries, and uses router.replace to enter the protected layout. Native form clients retain the existing redirect response. There is no extra browser session verification or router refresh.

Rate limiting and the active-owner lookup previously ran sequentially. They now run concurrently. Both must succeed before Better Auth verifies the password and creates a session. Password hashing, database session validation, active-artist authorization, CSRF origin checks and secure cookie settings are preserved. Database clients and the Better Auth instance already use module-level reuse. No session-cookie caching was introduced because it could delay revocation.

Sign-out already used one POST and awaited actual server revocation. It now cancels pending admin queries immediately and displays a spinner with Signing out... while preserving retry on failure. After success it clears admin queries and mutation state, broadcasts logout to other tabs and replaces the document with /login. This document navigation disposes prefetched private router state. Expired-session and logout handlers share one guarded redirect, fixing a race that aborted navigation in the extended browser test. A persisted browser-history restoration revalidates protected pages through a document reload. Existing cache clearing on 401 remains in place.

Dashboard queries and the persistent protected shell retain the previous performance work. Noncritical dashboard data loads through TanStack Query on client navigation, independently of successful authentication. The initial login page performs no database query.

## UI

Authentication-scoped Manrope Variable, locally bundled through Fontsource, preserves the rest of the application typography. A restrained white form, forest green actions, responsive spacing, clear hierarchy, accessible labels, password visibility control and native password-manager/autofill attributes improve usability. Error space is reserved to prevent error-message layout movement. Loading feedback is immediate React state, with reduced-motion support. Inputs remain readable at 16px on phones.

## Measurements

Five sessions against the local production build returned first-request sign-in of 505 ms and subsequent requests of 99, 88, 84 and 111 ms. Warm median was 93.5 ms. Sign-out took 44, 15, 15, 12 and 50 ms, median 15 ms. One browser form-to-admin URL transition took 393 ms. These API requests include password verification and durable database rate limiting. The UI transition measurement includes navigation, and does not assert that all dashboard data has rendered.

A final rerun after the redirect fix measured first-request sign-in at 973 ms, warm requests at 94/100/98/102 ms (median 99 ms), and sign-out at 27/15/15/13/15 ms (median 15 ms). The slow-network UI scenario added 300 ms deliberately and completed its form-to-admin transition in 688 ms. Exactly one submission was observed, with a disabled pending button. The first request differs from a measured hosted serverless cold start.

The previous performance report recorded a sign-in of 636 ms, but that run is not a matched baseline. The attempted fresh baseline server failed to start and produced no valid data. No before/after speedup percentage is claimed. Current live cold-start, warm latency and network-region contributions remain unverified. No deployment or production writes were performed for this task. Sub-100ms feedback and zero layout shift have not been quantified through a dedicated browser performance trace.

## Files

- src/app/(auth)/login/page.tsx and src/features/auth/sign-in-form.tsx
- src/app/api/auth/[operation]/route.ts
- src/features/admin/shell.tsx and src/lib/query-provider.tsx
- src/app/studio.css, package.json and pnpm-lock.yaml
- src/lib/sign-out.ts, tests/sign-out.test.ts and scripts/benchmark-navigation.mjs

## Verification

37 unit/integration tests pass, including new JSON sign-in cookie forwarding, credential rejection and origin checks, plus existing logout success, failure and cookie deletion tests. Production build and strict TypeScript passed. The production browser rehearsal verifies incorrect credentials, password visibility, responsive widths 390/768/1440, successful sign-in, five sign-in/out cycles and protected API rejection after logout. Extended checks cover pending-button state under added latency, exactly one sign-in POST, sign-out failure/retry, and protected page and back navigation after logout. All extended checks passed after correcting the competing-redirect race. The final production build, strict TypeScript, lint and all 37 tests passed.

The reproducible command is BRIDAL_BENCH_AUTH_ONLY=1 with BRIDAL_BENCH_POSTGRES_BIN pointing to the installed PostgreSQL bin directory, followed by node scripts/benchmark-navigation.mjs after pnpm build. It creates and cleans up a private local fixture. Use the normal environment-variable syntax for the current shell.
