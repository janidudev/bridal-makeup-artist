# Lumière Bridal Booking

The application includes a studio website, an account-free enquiry form and an artist dashboard.

See the [system feature inventory](docs/SYSTEM_FEATURES.md) for the customer website and management workspace.

## Run the demo

Use Node.js 24 and pnpm 12.

```sh
pnpm install --frozen-lockfile
pnpm dev
```

Open `http://localhost:3000`, `/book` or `/admin`. With no connection string, local development uses fictional records in IndexedDB. Set `BOOKING_MODE=demo` explicitly for a hosted demonstration.

## Connect Neon

Copy `.env.example` to `.env` if you do not already have one. Paste the pooled connection string from Neon's **Connect** dialog into `DATABASE_URL`, retaining `sslmode=require`. Set `APP_ORIGIN` to the exact app URL and set `BETTER_AUTH_SECRET` to a securely generated value. A local URL can use HTTP. Set `BOOKING_MODE=neon` on the hosted studio.

For a fresh Neon branch, run `pnpm db:migrate` followed by `pnpm owner:create your-email@example.com`. Owner provisioning prompts for the password without echoing it. Use `/login` to sign in. For an existing database or media migration, use the [deployment and recovery guide](docs/backend/DEPLOYMENT_GUIDE.md).

## Configure Resend

- Set `RESEND_API_KEY` to the sending key and `EMAIL_FROM` to an address on the verified sending domain.
- In Resend Webhooks, set the endpoint to `https://your-app.example/api/jobs/delivery` using your app's public HTTPS origin. Copy that endpoint’s Signing Secret into `RESEND_WEBHOOK_SECRET`.
- Use staging recipients to check password reset, booking mail and delivery updates. [Resend webhook verification](https://resend.com/docs/webhooks/verify-webhooks-requests)

```sh
pnpm lint
pnpm typecheck
pnpm test
pnpm exec playwright install chromium
pnpm test:e2e
pnpm build
```
