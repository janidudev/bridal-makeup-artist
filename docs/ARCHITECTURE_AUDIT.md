# Architecture audit

`src/lib/commands.ts` and `src/lib/schedule.ts` contain booking and scheduling rules. The public and admin routes share those rules. The demo repository persists a browser workspace in IndexedDB. Supabase production uses a server-side repository with revision control, transaction serialization and PostgreSQL constraints. See [System architecture](SYSTEM_ARCHITECTURE.md).

**P2 · Verified design limit · Medium complexity.** The workspace API and repository transfer a broad aggregate for admin reads and writes. A small deployment benefits from the simple model, but a growing history increases payload and transaction size and may make unrelated edits contend. Keep the aggregate while validating pilot volume. If measurements justify a split, introduce scoped reads and preserve atomic schedule writes. Verify with synthetic appointment history, payload sizes and lock timings.

**P2 · Potential recovery risk · Medium complexity.** Browser data belongs to its origin and profile. Clearing storage loses demo changes, while another computer has its own data. Stage real pilots on the hosted repository and test backup restoration there. Verify from two authenticated sessions with fictional records.
