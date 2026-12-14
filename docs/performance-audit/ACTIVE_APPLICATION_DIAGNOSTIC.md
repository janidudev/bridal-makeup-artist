# Active Next.js application diagnostic

Checked on 14 December 2026, Asia/Colombo.

**Port 3000 is the original `main` checkout running Next.js 16.5.1 in development mode with Neon.** It includes the shared public JavaScript, database idle timeout, Web Vitals and mobile Enquiries changes. The sidebar pending indicator and admin route loading boundary are present in the navigation worktree only. At the end of inspection, that worktree had no confirmed listening application server.

## Registered worktrees

| Absolute directory | Branch | Status at initial inspection | Latest commit |
| --- | --- | --- | --- |
| `E:\2026-2027 Clients\Bridal Makeup artists\booking management system` | `main`, aligned with local `origin/main` | 97 modified and 2 deleted tracked files, plus 120 untracked files | `348e9343298447e590e24d5310e18c69d7ebc65f` |
| `E:\2026-2027 Clients\Bridal Makeup artists\bridal-navigation-perf` | `perf/sidebar-navigation-phase-0-1` | 98 modified and 2 deleted tracked files, plus 131 untracked files | `348e9343298447e590e24d5310e18c69d7ebc65f` |

Both HEADs point to **Release Bridal Studio V2 and redesign the customer enquiry flow**, committed on 13 December 2026 at 10:27:44 +05:30. The counts reflect a shared workspace and may change during other work. The verified optimisation differences are working-tree changes on top of that commit. Git lists two worktrees. The adjacent project directory and inspected Claude worktree locations yielded no third checkout.

## Listening processes and browser

| Port | Listener | Project and served code |
| --- | --- | --- |
| **3000** | PID **17792**, Node running Next.js `start-server.js`. Parent PID **2696** runs `next dev` | Both working directories resolve to the original checkout. The homepage returned HTTP 200 with `data-booking-mode="neon"`, development assets and Turbopack HMR. Its chunks matched the original checkout’s `.next/dev` output. This is the original checkout’s current development tree on `main`. |
| 3001, 3100, 3101 | No listeners observed | Available when last checked. |
| 3126 | PID **16024**, `next start --hostname 127.0.0.1 --port 3126` | Working directory is the original checkout. This is a separate production process started 13 December at 17:50. Its homepage returned HTTP 500 and production chunks. The exact source snapshot behind the running process was not established. |
| 3140 | PID **21980**, `next start --hostname 127.0.0.1 --port 3140`, initially observed | Parent command was `node scripts/nav-phases.mjs`. That script is present in the navigation worktree and runs a production build against a disposable database. The process and parent had exited by the working-directory check, so attribution to that worktree is inferred. Port 3140 was free at the last check. |

Chrome, Brave and Code had established connections to loopback port 3000. The OS reported a Brave window titled **Bridal Studio**. The browser inspection runtime could not initialise, so the exact selected tab and its URL path remain unverified. Any tab connected to `localhost:3000` is reaching the `main` development server above. The prior wizard browser run used a temporary demo server on port **3137** in the original checkout.

## Source verification

| Improvement | Navigation worktree | Original checkout and port 3000 |
| --- | --- | --- |
| Public JavaScript bundle optimisation | Present. Public shell and sign-in import lightweight `components/display`. Gallery and wordmark use separate modules. The embedded wizard loads through a dynamic import. | Same relevant source. Port 3000 serves development assets, so the production byte savings reported by the audit were not remeasured here. |
| Database timeout | Present in `src/lib/backend/db.ts`. Both pools use a **120-second idle timeout**, up from 20 seconds at HEAD. The connection establishment timeout `connect_timeout` has no explicit override and was not the change described in the implementation report. | Same source. The running process’s established pool state was not measured. |
| Web Vitals | Present. Root layout renders `WebVitals`, collecting via `useReportWebVitals` and posting to `/api/vitals`. The handler calls the storage layer and migration `008_web_vitals_events.sql` is present. | Reporter, endpoint and migration also present. The port 3000 homepage response includes the Web Vitals component. Live ingestion and migration status were not tested. |
| Mobile Enquiries optimisation | Present. `data-table.tsx` uses native TanStack `useTable` with selected features. `appointment-list.tsx` memoises column definitions. This matches the mobile optimisation report in the original checkout. The navigation worktree’s implementation report predates the mobile phase. | Same relevant source. No authenticated route benchmark was run. |
| Sidebar navigation pending state | Present. `shell.tsx` uses `useLinkStatus` and renders `data-pending`. `studio.css` styles the pending link. The worktree’s production output includes the pending-state marker. | Absent from `main` source and therefore from its development route. Existing prefetch code alone does not supply this feedback. |
| Admin `loading.tsx` | Present at `src/app/(dashboard)/admin/loading.tsx`. It renders the shared `Loading` component. The worktree’s production server chunks reference the boundary. | Absent. |

The navigation worktree’s `.next/BUILD_ID` is `GH5Uv7PAEDqNkYyYRfmvC`. Its build files are on disk. No running process was conclusively tied to that build. The booking wizard’s `embedded-enquiry.tsx` has the same file hash in both checkouts, so the checkout mismatch affects the navigation tests and does not explain a difference in that source file.

## Launch the navigation worktree for verification

Run in a separate PowerShell terminal and open **http://127.0.0.1:3101/admin**.

```powershell
Set-Location -LiteralPath 'E:\2026-2027 Clients\Bridal Makeup artists\bridal-navigation-perf'
pnpm dev --hostname 127.0.0.1 --port 3101
```

The worktree has dependencies installed and contains `.env.example` only. With the default application configuration and no inherited Neon settings, the local server uses demo mode. For production-performance comparisons, use a fresh production build of this worktree and a known fixture. The browser-facing development check above confirms which checkout is running.

The investigation changed only this report. Existing servers, branches, environment settings and deployments were left in place.
