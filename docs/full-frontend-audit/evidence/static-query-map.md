# Static map: route → component → query → endpoint → freshness (source of `main` at 2af8684)

All admin keys are `["admin", ownerId, …]`. `staleTime`/`gcTime` from `src/features/admin/*-query.ts`.

| Route | Server component | Client component | Query key suffix | Endpoint | staleTime / gcTime | Prefetched on intent? | Server-rendered into first HTML? |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Shell (all admin) | `admin/layout.tsx` | `Shell` | `shell`; `notification-summary` | `GET /api/admin/shell`; `GET /api/admin/notifications?summary=1` | 30 s; 20 s / 5 min | n/a | **yes** (layout awaits both, dehydrated) |
| `/admin` Overview | `admin/page.tsx` | `DashboardScreen` → `Overview` | `dashboard` (+ `dashboard,days,from,to` for range counts) | `GET /api/admin/schedule/dashboard` (+ `…/counts`) | 30 s / 15 min | yes | **yes** (only on document loads) |
| `/admin/enquiries`, `/bookings` | `[...path]/page.tsx` | `AppointmentList` | `{kind},list,{params}` | `POST /api/admin/appointments/{kind}` | 30 s / 15 min, `keepPreviousData` | yes (default params) | no |
| `/admin/{kind}/[id]` | `[...path]/page.tsx` | `ProductionAppointment` → `AppointmentEditor` | `{kind},detail,{id},{day},{customer}`; `quotes,{id}`; `customers,booking-options,{term}` | `GET /api/admin/appointments/{kind}/{id}`; `GET /api/admin/quotes/{id}`; `GET /api/admin/appointments/customers` | 30 s / 5 min; 15 s; 30 s | yes (row hover) | no |
| `/admin/calendar` | `calendar/page.tsx` | `CalendarScreen` → dynamic `CalendarSurface` | `calendar,{YYYY-MM}` | `GET /api/admin/schedule/calendar?month=` | 25 s / 15 min, `keepPreviousData` | yes (+ chunk preload, next month at 900 ms idle) | no |
| `/admin/customers`, `/services` | `[...path]/page.tsx` | `Customers`, `Services` | `{kind},list,{params}` | `POST /api/admin/directory/{kind}` | customers 60 s / 15 min; services 5 min / 30 min | yes | no |
| `/admin/customers/[id]`, `/services/[id]` | `[...path]/page.tsx` | `ProductionCustomerEditor`, `ProductionServiceEditor` | `{kind},record,{id},{page}`; drafts `{kind},draft,{id}` | `GET /api/admin/records/{kind}/{id}?page=` | 60 s / 15 min; drafts ∞ | yes | no |
| `/admin/availability`, `/settings`, `/website` | `[...path]/page.tsx` | `ProductionConfiguration` | `settings,availability` · `settings,settings` · `website,website` | `GET /api/admin/configuration/{page}` | 5 min / 30 min | yes | no |
| `/admin/notifications` | `[...path]/page.tsx` | `ProductionNotifications` | `notifications,{page,unread}` | `GET /api/admin/notifications?page&unread` | 20 s | yes | no |
| Global search | – | `GlobalSearch` | `search,{term}` | `POST /api/admin/search` | 60 s / 5 min | no | no |

## Authentication path executed on every API request (`src/lib/backend/server.ts:9-18`)
1. `studioAuth().api.getSession({headers})` → Better Auth, Drizzle adapter on the **second** pool (`studioQueryDb()`, `max: 2`). No `cookieCache` is configured (`auth.ts:10-30`), so this is a database read on every request.
2. `select 1 from studio.artists where auth_user_id=… and active` on the first pool (`sql()`, `max: 4`).
These two run **sequentially before any data read** and use two different pools (two connections to keep warm).

## Invalidation fan-out (`src/lib/query-provider.tsx:78-136`, `server-state.tsx:76-138`)
`publishStudioChanges(topics)` (a) dispatches a window event and (b) posts to a `BroadcastChannel`. The provider listens on both, so **the publishing tab runs the invalidation twice**. `NotificationRefresh` runs it a third time when the notification-summary revisions change.

| Topic published | Admin query groups invalidated (`key[2]`) | Other |
| --- | --- | --- |
| `enquiries`, `bookings` | itself + `quotes`, `calendar`, `dashboard`, `notification-summary`, `search` (+ `shell` for `enquiries`) | `["public","availability"]` |
| `customers` | itself + `calendar`, `dashboard`, `search` | |
| `services` | itself + `calendar`, `dashboard` | `["public","availability"]`, `["public","studio"]` |
| `settings` | itself (**every** `settings,*` config query) + `calendar`, `dashboard`, `shell` | `["public","availability"]`, `["public","studio"]` |
| `website` | itself | `["public","studio"]` |
| `notifications` | itself + `notification-summary` | |
| `appointment-activity` | **every** query whose `key[3] === "detail"` (all open and cached enquiry/booking details) | |

Writers and the topics they publish: enquiry/booking editor `appointments.tsx:413-425` (`[kind,"notifications",…]`, plus a direct customer-record invalidation); calendar reschedule `calendar-panels.tsx:573` (`["bookings","customers","notifications"]`); services/customers `record-mutation.ts:247` (`[kind]`); configuration `server-state.tsx:66` (`["settings"]`/`["website","settings"]`/`["blocks","settings"]`); quotes `quote-panel.tsx:180-192`; notifications `server-state.tsx:186-200`.
