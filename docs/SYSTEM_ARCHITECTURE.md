# System architecture

Next.js App Router serves the public website, account-free enquiry flow and artist dashboard. Shared domain commands, Zod validation and scheduling rules sit outside routes.

Local demo mode uses IndexedDB and fictional records. Production uses Neon PostgreSQL, Drizzle and server-only scheduling transactions. Better Auth validates owner sessions against Neon. Vercel Blob holds images in a private store, with published and private content served through separate application authorization paths. TanStack Query hydrates and caches scoped reads. Upstash Redis optionally handles rate limits with a PostgreSQL fallback. The transactional outbox feeds QStash and Resend for delivery, and the application verifies provider webhooks.

The overview, calendar and record editors also use the authenticated snapshot endpoint against Neon. [Deployment guide](backend/DEPLOYMENT_GUIDE.md)
