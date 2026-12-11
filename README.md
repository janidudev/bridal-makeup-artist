# Lumière Bridal Booking

The demo includes a studio website, an account-free enquiry form, and an artist dashboard for bookings, customers, services, availability, travel, website content and notifications.

## Run the demo

Use Node.js 24 and pnpm 12.

```sh
pnpm install --frozen-lockfile
pnpm dev
```

Open `http://localhost:3000` for the portfolio, `/book` for an enquiry, and `/admin` for the artist’s workspace. Use the same browser profile or two tabs to demonstrate a live enquiry arriving and being confirmed. Demo data starts with fictional Australian records, uses the Sydney time zone, and persists locally in IndexedDB. Keep real customer information out of the demo.

```sh
pnpm lint
pnpm typecheck
pnpm test
pnpm exec playwright install chromium
pnpm test:e2e
pnpm build
```

The database suite runs the SQL migration in an embedded PostgreSQL instance with local stand-ins for Supabase-managed schemas. Browser tests exercise the demo in Chromium and generate responsive page captures under `test-results`.

## Provision a production studio

1. Create a dedicated Supabase project for the studio. Apply `supabase/migrations/001_booking_workspace.sql`. Use the project’s PostgreSQL connection string with TLS enabled. Restrict database and service credentials to the server.
2. Disable public registration in Supabase Auth. Create the artist account, then link its Auth user UUID with `insert into studio.artists (auth_user_id) values ('<artist-uuid>');`. Configure the Auth site URL and allow the exact HTTPS origin’s `/auth/callback` URL. Configure SMTP and test reset delivery before sharing access.
3. Use `.env.example` to fill in the server environment. Set `BOOKING_MODE=supabase` and `APP_ORIGIN` to the production URL. Put the app behind trusted HTTPS ingress. If you set `TRUSTED_CLIENT_IP_HEADER`, configure ingress to remove client-supplied copies of that header and set it to the verified address. The limiter uses one shared bucket when the header is unset. Schedule deletion of `studio.request_limits` rows older than seven days.
4. Sign in at `/login`. Set the business profile, address, modes, hours, policies, service catalogue, travel estimates and website content in the dashboard. The production workspace starts empty. Test anonymous access, a password reset, private media retrieval, booking conflict handling from two independent sessions, hold expiry and cancellation before taking bookings.
5. Configure and verify backups for the PostgreSQL database and both Storage buckets. Perform a staging restore of records, reservations and image objects before launch. Serve the app behind a host that supports request bodies up to the application’s configured limits or reduce image and request limits to match that host.

Booking notifications appear in the artist dashboard. The code includes booking email templates. Customer email and WhatsApp delivery require a configured integration. Supabase Auth handles account recovery mail separately.

The portfolio uses two fictional editorial portraits created with the built-in ImageGen tool. The prompts requested natural bridal makeup portraits with warm daylight, one with pinned dark hair and peach-toned makeup and one with a curly bun and bronzed makeup. Project copies are `public/bridal-editorial.webp` and `public/bridal-portrait.webp`.

# bridal-makeup-artist
