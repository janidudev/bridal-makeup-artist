# Predictive prefetching proposal

Status: awaiting approval. See the [measured baseline](PERFORMANCE_TEST_RESULTS.md), [workflow map](PREFETCH_WORKFLOW_MAP.md), [query strategy](QUERY_CACHE_STRATEGY.md) and [mutation strategy](MUTATION_STRATEGY.md).

## Audit findings

| Area           | Existing behaviour                                                                                                                                   | Gap                                                                                                                       |
| -------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| Navigation     | Persistent admin layout. Sidebar primes routes and most destination queries on hover or focus. A 2.5-second timer warms one likely appointment list. | Hover fires immediately, pointer-down has no explicit trigger and speculative requests lack a shared budget.              |
| Details        | Customer and service editors have bounded detail queries. Artist quotes have owner-scoped options.                                                   | Enquiry and booking editors still read the full workspace. Customer and service record links lack targeted query warming. |
| Calendar       | Visible month uses a bounded, cached query. Period intent warms a month on hover or focus.                                                           | Both adjacent months are not warmed after the active range settles.                                                       |
| Public enquiry | Catalogue has server hydration. Availability is debounced, keyed by a request fingerprint and abortable.                                             | Exact date prediction must wait for sufficient inputs and reuse the wizard's query identity.                              |
| Mutations      | Customer, service and notification paths already have optimistic updates. Quote and scheduling writes wait for persistence.                          | Some notifications roll back an entire page snapshot. Legacy appointment writes limit scoped cache reconciliation.        |

## Implementation order

1. Add a shared scheduler in the existing browser provider. Start with a 65 ms hover delay, immediate focus and pointer-down triggers, and two simultaneous speculative data requests. Use Next.js route invalidation and its own route request scheduling. Reuse each destination's TanStack Query options. [Next.js prefetching](https://nextjs.org/docs/app/guides/prefetching) · [TanStack Query prefetching](https://tanstack.com/query/latest/docs/framework/react/guides/prefetching)
2. Migrate sidebar, alternate navigation and existing customer and service detail links. Cancel queued hover work when intent ends. Drop queued work on session changes. Keep work that active observers have adopted. Use normal query freshness and session safeguards. [TanStack Query cancellation](https://tanstack.com/query/latest/docs/framework/react/guides/query-cancellation)
3. Gate predictions on active page readiness. Give explicit intent priority over record, workflow and idle work. Pause speculation in hidden or offline tabs, during writes and on Save-Data or constrained connections. Add a disable switch for testing. Avoid automatic prefetch on every table row.
4. Add bounded enquiry and booking detail reads before enabling data warming for those routes. Include customer and relevant service context in the response when it removes a dependent request. Integrate adjacent calendar windows and safe public enquiry targets.
5. Reconcile saved records and test targeted refresh, overlapping mutations, rollback and booking conflicts. Measure which speculative responses the destination consumes. Keep transaction validation and reservation constraints in place.

Record trigger, freshness, consumption, bytes and timings with resource labels. Exclude record identifiers, quote tokens, search terms and addresses from telemetry. Use matched normal and throttled browser runs before increasing prediction coverage.

## Implementation status

The shared queue is active for sidebar navigation, record and search links, notification links and calendar navigation. Desktop calendar idle warming prepares one adjacent month. Detail reads use owner-scoped query keys and the same details request on intent and when the page opens. Enquiry details also provide initial quote data to the quote panel. The dedicated booking-customer lookup caps each response at 25 rows. Only the inspected appointment includes activity, quote, notes and photos.

Record-scoped browser commands cover editor saves, review and customer communication, holds, confirmation, decline, cancellation, completion, calendar drag and resize, and private notes. Scheduling commands still re-read the authoritative server workspace inside the existing transaction. The private-note path writes only the selected record, its activity, and the legacy revision. Calendar opening search uses month-bounded server reads and returns only the first qualifying range. Calendar settings and blocks use the configuration API. The legacy endpoint is still available for compatibility and fixture benchmarking.

The Australian staging comparison requires an Australian runner and two comparable, isolated staging configurations. Use the same fixtures, app commit, origins, request sequences and network class for the existing Eastern US placement and the proposed Sydney placement. Report client-to-app, app-to-database and app-to-Redis separately. Separate cold start, Neon wake-up and fresh connection overhead from warm API and committed booking latency. Record p50, p95, p99 and sample counts per scenario. No deployment, region change or paid resource was created for this phase.
