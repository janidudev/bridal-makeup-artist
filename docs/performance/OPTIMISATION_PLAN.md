# Navigation optimisation plan

1. Capture the authenticated production-build baseline with fictional data, and verify that the sidebar and header stay mounted.
2. Give Overview and Calendar focused route entry points and bounded, authenticated data reads. Keep existing editor and scheduling transactions in place.
3. Serve frequently visited resource pages from session-scoped TanStack Query. Prefetch the route and matching data on sidebar hover or focus. During quiet foreground use, prefetch one priority list.
4. Keep working data, cancellation, background refresh and targeted invalidation. Revalidate schedule projections after booking, availability, customer and enquiry changes.
5. Measure after the changes on the same fixture. Compare navigation, background requests, payload, query execution, calendar interactions and representative writes.

| Query | Stale time | Inactive retention |
| --- | ---: | ---: |
| Dashboard and day counts | 30 s | 15 min |
| Calendar month | 25 s | 15 min |
| Bookings and enquiries | 30 s | 15 min |
| Customers | 60 s | 15 min |
| Services and configuration | 5 min | 30 min |
| Notification summary | 20 s | 5 min |

The 100 ms target applies to cached and prefetched dashboard clicks. First visits also depend on route code, rendering and the network. A regional move requires a staged data migration and a before-and-after check with Australian probes.
