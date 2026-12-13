# Next.js Performance & Optimization Engineering Checklist

**Reusable project standard \| Version 1.0 \| Review date: 13 December
2026**

> Use this document as a repeatable engineering standard for every new
> or existing Next.js system. Copy it into the project repository as
> `docs/NEXTJS_PERFORMANCE_AND_OPTIMIZATION_CHECKLIST.md`.
>
> This is a checklist and evidence record, not permission to add every
> optimization everywhere. Measure first, choose the smallest effective
> change, verify it in a production build, and record the result.

------------------------------------------------------------------------

## 1. Project profile

Complete this section at the beginning of each project.

  ---------------------------------------------------------------------------------------------
  Item                                Project details
  ----------------------------------- ---------------------------------------------------------
  Project / product name              `[FILL IN]`

  Next.js version                     `[FILL IN: exact version from package.json / lockfile]`

  Router                              `[App Router / Pages Router / both]`

  React version                       `[FILL IN]`

  Rendering strategy                  `[Static / dynamic / hybrid / ISR / streaming]`

  Data-fetching library               `[e.g. TanStack Query / SWR / native fetch / none]`

  Database and region                 `[FILL IN]`

  Hosting / runtime region            `[FILL IN]`

  Authentication provider             `[FILL IN]`

  Main user types / roles             `[FILL IN]`

  Critical routes                     `[FILL IN]`

  Expected traffic / concurrency      `[FILL IN]`

  Performance owner                   `[FILL IN]`

  Audit date / release                `[FILL IN]`
  ---------------------------------------------------------------------------------------------

### Rules for using this standard

-   [ ] Confirm the exact installed Next.js and React versions before
    using documentation or copying implementation examples.
-   [ ] Use the documentation for the project's installed major version
    and router. Do not blindly apply App Router instructions to a Pages
    Router project.
-   [ ] Record the current architecture before changing it. Do not
    replace the router, data-fetching library, cache strategy or
    deployment platform without measured justification.
-   [ ] Mark every checklist item as **Pass**, **Fail**, **Not
    applicable** or **Not yet tested**. Add a short reason for every Not
    applicable item.
-   [ ] A checkbox is not evidence by itself. Link a test, trace,
    dashboard, query plan, code location or measurement where practical.
-   [ ] Do not trade correctness, data isolation, accessibility or
    security for a faster-looking interaction.

------------------------------------------------------------------------

## 2. Performance objectives and acceptance criteria

Set route-specific budgets before optimization. Use the following as
default user-experience targets, then adjust for the product and
audience.

### Core Web Vitals

-   [ ] **LCP (Largest Contentful Paint):** at or below 2.5 seconds at
    the 75th percentile.
-   [ ] **INP (Interaction to Next Paint):** at or below 200
    milliseconds at the 75th percentile.
-   [ ] **CLS (Cumulative Layout Shift):** at or below 0.1 at the 75th
    percentile.
-   [ ] Collect real-user measurements where traffic permits; do not
    rely on Lighthouse alone.
-   [ ] Segment measurements by route, device class, geography and user
    type where useful.

### Project-specific budgets

Fill these in rather than assuming one number fits every application.

  -------------------------------------------------------------------------
  Metric                        Budget             Measured Pass?
  --------------- -------------------- -------------------- ---------------
  Initial JS                   `[SET]`           `[RECORD]` `[ ]`
  transferred                                               
  (critical                                                 
  route)                                                    

  Route                        `[SET]`           `[RECORD]` `[ ]`
  transition,                                               
  warm cache                                                

  Route                        `[SET]`           `[RECORD]` `[ ]`
  transition,                                               
  cold cache                                                

  API p75                      `[SET]`           `[RECORD]` `[ ]`
  latency,                                                  
  critical                                                  
  endpoint                                                  

  Database query               `[SET]`           `[RECORD]` `[ ]`
  p95, critical                                             
  query                                                     

  Largest page                 `[SET]`           `[RECORD]` `[ ]`
  payload                                                   

  Long tasks over              `[SET]`           `[RECORD]` `[ ]`
  50 ms on key                                              
  flow                                                      

  Memory after                 `[SET]`           `[RECORD]` `[ ]`
  repeated                                                  
  navigation                                                

  Error rate on                `[SET]`           `[RECORD]` `[ ]`
  critical flows                                            
  -------------------------------------------------------------------------

**Acceptance rule:** define budgets against the actual user journey and
production-like environment. Do not declare success based only on a
local development server or a single Lighthouse run.

------------------------------------------------------------------------

## 3. Baseline audit --- measure before changing code

### 3.1 User journeys and routes

-   [ ] List all important public/customer routes and
    authenticated/admin routes.
-   [ ] Identify the top five most-used routes and the five most
    business-critical routes.
-   [ ] Record the main journeys: sign-in, dashboard landing, list →
    detail, create/edit, calendar, checkout/payment or other critical
    workflows.
-   [ ] Test first load, client-side navigation, browser back/forward,
    refresh and direct deep-link access.
-   [ ] Test both cold-cache and warm-cache navigation.
-   [ ] Test with realistic data volume, not only empty development
    tables.
-   [ ] Test on a representative mid-range mobile device and a typical
    desktop.
-   [ ] Test on a throttled network as well as a normal connection.

### 3.2 Browser and React profiling

-   [ ] Capture Chrome DevTools Performance traces for slow routes and
    interactions.
-   [ ] Identify long tasks, main-thread blocking, JavaScript execution,
    style recalculation, layout and paint costs.
-   [ ] Use React Profiler to identify expensive commits, repeated
    renders and expensive component trees.
-   [ ] Record component render/commit counts for key interactions.
-   [ ] Inspect memory after repeated route changes, opening/closing
    dialogs and switching accounts.
-   [ ] Check for detached DOM nodes, retained event listeners,
    subscriptions and unbounded client caches.
-   [ ] Separate server response time, network transfer time, client
    scripting and rendering time.

### 3.3 Network and API profiling

-   [ ] Inspect the browser Network panel with cache disabled and
    enabled.
-   [ ] Record request count, request initiators, transferred bytes,
    response sizes and timing.
-   [ ] Identify duplicate requests and requests that return data
    already available in memory.
-   [ ] Identify sequential request waterfalls that could be
    parallelized or redesigned.
-   [ ] Check whether API responses include unnecessary fields or entire
    database records.
-   [ ] Measure p50, p75 and p95 latency for critical endpoints.
-   [ ] Confirm requests are cancelled or ignored safely when a user
    changes route, filter or search term.
-   [ ] Verify speculative requests are useful and do not overwhelm the
    server or database.

### 3.4 Database profiling

-   [ ] Capture slow-query logs or equivalent database telemetry.
-   [ ] Inspect query plans for high-cost queries.
-   [ ] Check indexes against real filters, joins, ordering and
    tenant/user scope.
-   [ ] Identify N+1 queries, repeated lookups and over-fetching.
-   [ ] Measure connection acquisition time separately from query
    execution time.
-   [ ] Confirm application/serverless region and database region are
    appropriately close.
-   [ ] Test realistic concurrency and connection-pool behaviour.
-   [ ] Check pagination and sorting remain efficient as tables grow.

**Baseline evidence:** attach traces, screenshots, query plans, API
timing summaries and the list of slow routes to the project's
performance report.

------------------------------------------------------------------------

## 4. Navigation and predictive prefetching

The goal is to prepare likely next navigation without downloading
everything or triggering unnecessary work.

### 4.1 Use Next.js navigation correctly

-   [ ] Use `next/link` for normal internal navigation.
-   [ ] Confirm automatic route prefetching is working in a production
    build.
-   [ ] Understand the installed Next.js version's behaviour for static
    and dynamic routes.
-   [ ] Add route-level `loading.tsx` boundaries where they improve
    streaming and partial prefetching.
-   [ ] Use `router.prefetch()` only for routes not adequately covered
    by automatic prefetching or where measured user intent justifies it.
-   [ ] Preserve layouts and shared route segments where appropriate to
    avoid unnecessary remounting.
-   [ ] Test direct URL entry, refresh and browser history after
    navigation changes.
-   [ ] Ensure route rendering and prefetching do not trigger mutations,
    emails, analytics events or other side effects.

### 4.2 Intent-based prefetch triggers

For high-value navigation links only:

-   [ ] Prefetch on pointer hover after a short intent threshold where
    appropriate.
-   [ ] Prefetch on keyboard focus so keyboard users receive equivalent
    benefits.
-   [ ] Consider pointer down/touch intent for mobile, without blocking
    the click.
-   [ ] Consider viewport visibility for a small number of likely next
    destinations.
-   [ ] Use navigation history or measured usage patterns only when they
    improve prediction accuracy.
-   [ ] Debounce or deduplicate repeated prefetch triggers.
-   [ ] Avoid prefetching every row, every link in a huge table or every
    possible destination.
-   [ ] Respect `Save-Data`, constrained networks or user preferences
    where practical.
-   [ ] Track prefetch hit rate, unused prefetches, bytes transferred
    and backend cost.
-   [ ] Disable or reduce speculative prefetching when it harms
    bandwidth, battery, server load or database capacity.

### 4.3 Route prefetch and data prefetch are different

-   [ ] Treat route prefetching (route code/RSC payload) separately from
    application data prefetching.
-   [ ] If a page uses client-side queries, prefetch the required query
    data using the existing data-fetching library.
-   [ ] Reuse the same query key and query function between prefetch and
    the destination page.
-   [ ] Set an intentional freshness policy; do not assume prefetched
    data is always current.
-   [ ] On navigation, render cached data immediately when safe and
    refresh in the background when appropriate.
-   [ ] Avoid prefetching large detail payloads when a lightweight
    summary is enough.
-   [ ] Ensure a failed or abandoned prefetch does not break the actual
    navigation.
-   [ ] Verify that prefetching does not expose private data to
    unauthenticated users or another account/tenant.

### 4.4 Predictive prefetch safety

-   [ ] Prefetch operations are read-only and side-effect free.
-   [ ] Server authorization is still enforced when the actual page/API
    is requested.
-   [ ] Private data is scoped to the authenticated user and tenant.
-   [ ] Logout, account switching and permission changes clear or
    isolate relevant client cache entries.
-   [ ] Sensitive responses are not placed in shared/public caches.
-   [ ] Rate limits and database load account for speculative traffic.
-   [ ] Analytics count an actual page view only when the user visits,
    not merely when a route is prefetched.

------------------------------------------------------------------------

## 5. Data fetching and request-waterfall optimization

-   [ ] Identify independent data requests and start them in parallel
    where possible.
-   [ ] Remove avoidable client → API → server → database round trips.
-   [ ] Avoid fetching the same resource independently in multiple
    components.
-   [ ] Use a shared, well-defined data-access layer.
-   [ ] Fetch only the fields required by the screen.
-   [ ] Use pagination, cursor pagination or bounded result sets for
    large collections.
-   [ ] Avoid returning thousands of rows to render a small visible
    table.
-   [ ] Debounce search input and cancel/ignore obsolete searches.
-   [ ] Use server-side filtering and sorting for large datasets.
-   [ ] Avoid dependent query waterfalls where the API can return the
    required related data efficiently.
-   [ ] Consider a purpose-built dashboard summary endpoint when many
    widgets need overlapping data.
-   [ ] Keep API response shapes stable, typed and minimal.
-   [ ] Validate query parameters and enforce maximum page size.
-   [ ] Handle loading, empty, error, partial and stale states
    explicitly.
-   [ ] Avoid blocking the whole page on non-critical widgets.

### Server Components and Client Components

-   [ ] Keep components as Server Components by default in the App
    Router.
-   [ ] Add `'use client'` only at the smallest boundary that needs
    state, effects, event handlers or browser APIs.
-   [ ] Do not move an entire page or layout to the client merely to
    support one interactive control.
-   [ ] Keep database access and secret-bearing code on the server.
-   [ ] Pass minimal serializable data into Client Components.
-   [ ] Avoid duplicate fetching on the server and client during
    hydration.
-   [ ] Where using TanStack Query, use a deliberate
    server-prefetch/hydration strategy and consistent query keys.
-   [ ] Confirm the chosen strategy matches the installed TanStack Query
    version.

------------------------------------------------------------------------

## 6. Caching strategy and data freshness

Caching must be designed per data type. Do not cache everything by
default.

### 6.1 Classify data

  -----------------------------------------------------------------------
  Data class              Typical examples        Default approach
  ----------------------- ----------------------- -----------------------
  Public and rarely       Marketing content,      Static/cacheable with
  changing                public FAQs             planned revalidation

  Public and frequently   Public availability or  Short freshness window
  changing                current offers          or dynamic fetch

  User-specific           Profile, personal       Private, user-scoped
                          preferences             cache

  Tenant-specific         Business bookings,      Tenant-scoped cache;
                          customers, reports      never shared across
                                                  tenants

  Highly sensitive        Financial/private       Avoid shared caching;
                          records, credentials    apply strict access
                                                  controls

  Live/rapidly changing   Active calendar status, Short freshness or
                          live operational state  explicit refresh
                                                  strategy
  -----------------------------------------------------------------------

### 6.2 Cache implementation checks

-   [ ] Document each important query's cache key, owner/scope,
    freshness and invalidation rules.
-   [ ] Ensure cache keys include all relevant identity/scope/filter
    dimensions.
-   [ ] Never use a shared cache key for data that differs by user or
    tenant.
-   [ ] Use request memoization/deduplication only where its scope and
    semantics are understood.
-   [ ] Distinguish Next.js server/data caching from browser, router and
    TanStack Query caches.
-   [ ] Use explicit cache/revalidation configuration appropriate to the
    installed Next.js version.
-   [ ] Invalidate only the affected queries/tags/paths after a
    mutation.
-   [ ] Avoid broad invalidation that forces unrelated pages to refetch.
-   [ ] Ensure mutations update or invalidate every affected view
    consistently.
-   [ ] Define behaviour for stale data, background refetch errors and
    offline states.
-   [ ] Test cache behaviour after logout, login as another user, tenant
    switch and role change.
-   [ ] Test that deleted or revoked data is not still accessible
    through stale caches.
-   [ ] Monitor cache hit/miss rates and memory consumption where
    possible.

------------------------------------------------------------------------

## 7. Rendering, React and interaction performance

-   [ ] Use React Profiler to verify actual render improvements.
-   [ ] Remove unnecessary state and duplicated derived state.
-   [ ] Keep state close to the components that use it.
-   [ ] Split large components by responsibility and update frequency.
-   [ ] Avoid broad context providers that rerender the entire
    application for small changes.
-   [ ] Use selective subscriptions or selectors for large shared
    stores.
-   [ ] Use `memo`, `useMemo` and `useCallback` only when profiling
    shows a benefit or stable references are required.
-   [ ] Avoid expensive computations during every render.
-   [ ] Move expensive transformations to the server or a worker when
    appropriate.
-   [ ] Virtualize large tables, lists and calendars when the rendered
    item count justifies it.
-   [ ] Keep event handlers and subscriptions stable and clean them up
    correctly.
-   [ ] Avoid layout thrashing from repeated read/write DOM operations.
-   [ ] Prefer transform/opacity animations over animations that
    repeatedly trigger layout.
-   [ ] Respect `prefers-reduced-motion`.
-   [ ] Keep typing, drag/drop, calendar scrolling and modal
    interactions responsive.
-   [ ] Do not block user input while non-critical calculations run.

------------------------------------------------------------------------

## 8. Streaming, loading states and perceived speed

-   [ ] Add route-level `loading.tsx` for routes that benefit from a
    streamed loading shell.
-   [ ] Use nested React Suspense boundaries around independently
    loading sections.
-   [ ] Render critical content before non-critical dashboard widgets.
-   [ ] Use skeletons that match the final layout and do not cause
    layout shifts.
-   [ ] Keep loading indicators local to the section being updated.
-   [ ] Use optimistic updates only when rollback and error recovery are
    correct.
-   [ ] Prevent duplicate submissions while a mutation is pending.
-   [ ] Preserve user input if a request fails.
-   [ ] Avoid fake progress indicators that imply work is complete when
    it is not.
-   [ ] Ensure loading states are accessible to screen readers.

------------------------------------------------------------------------

## 9. JavaScript, bundles and third-party scripts

-   [ ] Generate and inspect a production bundle analysis.
-   [ ] Identify the largest route chunks and shared client bundles.
-   [ ] Remove unused dependencies, duplicate packages and unnecessary
    polyfills.
-   [ ] Lazy-load heavy editors, charts, maps, rich text, PDF tools and
    complex dialogs when appropriate.
-   [ ] Do not lazy-load content required immediately for the initial
    viewport.
-   [ ] Load third-party analytics, chat widgets and marketing scripts
    only when needed.
-   [ ] Review the cost of each third-party script on the main thread.
-   [ ] Avoid importing an entire utility or icon library when a small
    import is sufficient.
-   [ ] Use dynamic imports at appropriate component boundaries.
-   [ ] Check that code splitting does not create new request
    waterfalls.
-   [ ] Compare bundle sizes before and after each significant change.

------------------------------------------------------------------------

## 10. Images, fonts, media and static assets

-   [ ] Use `next/image` or an equivalent optimized image pipeline for
    content images.
-   [ ] Provide correct image dimensions or aspect ratios to prevent
    layout shifts.
-   [ ] Use responsive image sizes and modern formats where supported.
-   [ ] Set priority/loading behaviour only for genuinely critical
    above-the-fold images.
-   [ ] Lazy-load below-the-fold images.
-   [ ] Avoid loading full-resolution portfolio images into thumbnail
    grids.
-   [ ] Generate appropriately sized thumbnails and use a lightbox for
    full-size viewing.
-   [ ] Compress videos and avoid autoplaying large videos on
    constrained devices.
-   [ ] Use poster images and defer non-essential media.
-   [ ] Self-host or optimize fonts where appropriate; subset fonts and
    limit weights.
-   [ ] Preload only critical fonts/assets and avoid excessive preloads.
-   [ ] Configure remote image domains/patterns narrowly.
-   [ ] Use long-lived immutable caching only for versioned/static
    assets.

------------------------------------------------------------------------

## 11. API, database and infrastructure performance

### API layer

-   [ ] Measure endpoint p50/p75/p95 latency.
-   [ ] Keep endpoints bounded and enforce pagination/maximum response
    sizes.
-   [ ] Avoid chatty APIs when one well-designed response can serve a
    screen.
-   [ ] Apply request deduplication where safe.
-   [ ] Use appropriate timeouts and cancellation.
-   [ ] Retry only transient failures and use bounded backoff with
    jitter.
-   [ ] Avoid retry storms and duplicate mutation execution.
-   [ ] Use idempotency keys for operations where duplicate submissions
    would cause harm.
-   [ ] Return appropriate status codes and small error payloads.
-   [ ] Avoid exposing stack traces or internal database details to
    clients.

### Database

-   [ ] Inspect query plans for critical list, search, detail and
    dashboard queries.
-   [ ] Add indexes based on observed query patterns, not guesswork.
-   [ ] Verify composite indexes match filters and sort order.
-   [ ] Avoid N+1 queries and repeated per-row lookups.
-   [ ] Select only required columns.
-   [ ] Use cursor pagination for large or frequently changing datasets
    where appropriate.
-   [ ] Keep transactions short and avoid holding locks while waiting
    for external services.
-   [ ] Review connection pooling and serverless connection limits.
-   [ ] Keep compute/application and database regions close where
    practical.
-   [ ] Monitor database CPU, memory, I/O, connections, slow queries and
    lock waits.
-   [ ] Load-test realistic read/write patterns.

### Hosting and delivery

-   [ ] Verify runtime region and database region.
-   [ ] Use a CDN for suitable public static assets.
-   [ ] Configure compression and caching headers appropriately.
-   [ ] Inspect cold-start behaviour where serverless functions are
    used.
-   [ ] Monitor function duration, memory, errors and concurrency.
-   [ ] Confirm production build output and deployment configuration.
-   [ ] Avoid unnecessary middleware/proxy work on every request.
-   [ ] Check redirects, rewrites and external API calls for extra
    latency.

------------------------------------------------------------------------

## 12. Forms, mutations and optimistic interaction

-   [ ] Validate user input on the server even when client validation
    exists.
-   [ ] Keep mutation payloads minimal.
-   [ ] Prevent accidental duplicate submissions.
-   [ ] Use optimistic UI only when the expected result can be predicted
    safely.
-   [ ] Provide rollback or reconciliation if the server rejects an
    optimistic update.
-   [ ] Update the relevant cache after success.
-   [ ] Invalidate only dependent queries.
-   [ ] Ensure concurrent edits cannot silently overwrite newer data.
-   [ ] Use transactions/locking/version checks where business rules
    require them.
-   [ ] Make important mutations idempotent where retry or double-click
    is possible.
-   [ ] Keep the interface responsive while the server confirms the
    operation.
-   [ ] Show clear success and failure feedback.

------------------------------------------------------------------------

## 13. Monitoring and observability

-   [ ] Capture Core Web Vitals from real users where possible.
-   [ ] Monitor route transition timings and critical interaction
    timings.
-   [ ] Track API latency, error rates and request volume.
-   [ ] Track database query latency and connection health.
-   [ ] Track client-side exceptions and failed network requests.
-   [ ] Add correlation/request IDs to connect frontend, API and
    database events.
-   [ ] Record useful structured logs without recording secrets or
    unnecessary personal data.
-   [ ] Monitor prefetch hit rate, wasted prefetches and speculative
    request volume.
-   [ ] Set alerts for regressions in critical user journeys.
-   [ ] Establish a performance dashboard and review it after releases.
-   [ ] Compare production measurements before and after each
    optimization release.

------------------------------------------------------------------------

## 14. Test and release gate

### Required test matrix

-   [ ] Production build succeeds.
-   [ ] TypeScript checks pass.
-   [ ] ESLint/lint checks pass.
-   [ ] Unit tests pass for affected logic.
-   [ ] Integration tests pass for affected data flows.
-   [ ] End-to-end tests pass for critical user journeys.
-   [ ] Browser tests cover desktop and mobile layouts.
-   [ ] Keyboard navigation and focus behaviour work.
-   [ ] No console errors or unhandled promise rejections on critical
    routes.
-   [ ] No unexpected duplicate API requests.
-   [ ] No stale or cross-user data after login/logout/account
    switching.
-   [ ] No broken direct route access, refresh or browser back/forward.
-   [ ] Performance tests run against a production build.
-   [ ] Load tests cover expected concurrency and peak traffic.
-   [ ] Database backup/restore and deployment rollback procedures are
    understood.

### Before/after evidence

  Area                   Before       After        Evidence / link
  ---------------------- ------------ ------------ -----------------
  Slowest route          `[VALUE]`    `[VALUE]`    `[LINK]`
  Route transition       `[VALUE]`    `[VALUE]`    `[LINK]`
  Largest JS chunk       `[VALUE]`    `[VALUE]`    `[LINK]`
  API p95                `[VALUE]`    `[VALUE]`    `[LINK]`
  DB query p95           `[VALUE]`    `[VALUE]`    `[LINK]`
  LCP / INP / CLS        `[VALUES]`   `[VALUES]`   `[LINK]`
  Errors / regressions   `[VALUE]`    `[VALUE]`    `[LINK]`

### Release decision

-   [ ] All critical performance regressions are resolved or explicitly
    accepted by the owner.
-   [ ] No correctness, data-isolation, accessibility or security
    regression was introduced.
-   [ ] All critical user journeys pass in a production-like
    environment.
-   [ ] Performance budgets are met or exceptions are documented with an
    owner and deadline.
-   [ ] Monitoring and rollback are ready.

**Release status:** `[READY / NOT READY / CONDITIONAL]`

**Approved by:** `[NAME]`

**Date:** `[DATE]`

**Outstanding issues:** `[LINK TO ISSUES]`

------------------------------------------------------------------------

## 15. Optimization prioritization framework

Prioritize work using evidence, user impact and risk.

  -----------------------------------------------------------------------
  Priority                Definition              Typical examples
  ----------------------- ----------------------- -----------------------
  P0 --- Critical         Blocks core journeys or Broken navigation, very
                          causes severe           slow critical API,
                          production degradation  main-thread freeze

  P1 --- High             Frequently affects      Large request
                          important user          waterfall, slow
                          workflows               dashboard queries,
                                                  oversized route bundle

  P2 --- Medium           Noticeable but limited  Expensive non-critical
                          impact                  widget, redundant
                                                  background requests

  P3 --- Low              Minor or speculative    Tiny render reduction
                          improvement             with no measurable user
                                                  impact
  -----------------------------------------------------------------------

For every proposed optimization, record:

1.  **Observed problem:** what users or measurements show.
2.  **Root cause:** evidence identifying the bottleneck.
3.  **Proposed change:** smallest safe intervention.
4.  **Expected benefit:** measurable outcome and affected routes.
5.  **Trade-offs:** bandwidth, memory, freshness, complexity, cost and
    security.
6.  **Verification:** test and measurement used to prove the result.
7.  **Rollback:** how to revert safely if the result is worse.

Do not optimize based on intuition alone. Avoid premature memoization,
blanket caching, indiscriminate prefetching and adding libraries without
a demonstrated need.

------------------------------------------------------------------------

## 16. Recommended repeatable workflow for every new system

1.  **Discover:** record versions, architecture, routes, data flows,
    infrastructure and expected usage.
2.  **Baseline:** profile critical journeys and save measurements before
    changing anything.
3.  **Prioritize:** rank bottlenecks by user impact, frequency, severity
    and implementation risk.
4.  **Design:** select the smallest architecture-compatible improvement.
5.  **Implement:** make one logical group of changes at a time.
6.  **Verify:** run tests and compare production-build measurements
    against the baseline.
7.  **Review:** inspect security, data freshness, cache isolation,
    accessibility and failure behaviour.
8.  **Document:** record what changed, evidence, trade-offs and
    unresolved risks.
9.  **Release:** deploy progressively where possible and monitor
    real-user results.
10. **Repeat:** review after significant feature releases and when
    production telemetry shows regression.

------------------------------------------------------------------------

## 17. Official engineering references

Always verify these pages against the exact Next.js, React and TanStack
Query versions used by the project.

### Next.js

-   [Production
    Checklist](https://nextjs.org/docs/app/guides/production-checklist)
-   [Prefetching](https://nextjs.org/docs/app/guides/prefetching)
-   [Linking and
    Navigating](https://nextjs.org/docs/app/getting-started/linking-and-navigating)
-   [Fetching
    Data](https://nextjs.org/docs/app/getting-started/fetching-data)
-   [Caching](https://nextjs.org/docs/app/guides/caching)
-   [Lazy Loading](https://nextjs.org/docs/app/guides/lazy-loading)
-   [Package
    Bundling](https://nextjs.org/docs/app/guides/package-bundling)
-   [Data Security](https://nextjs.org/docs/app/guides/data-security)
-   [Analytics](https://nextjs.org/docs/app/guides/analytics)

### TanStack Query (if used)

-   [Prefetching and Router
    Integration](https://tanstack.com/query/latest/docs/framework/react/guides/prefetching)
-   [Performance and Request
    Waterfalls](https://tanstack.com/query/latest/docs/framework/react/guides/request-waterfalls)
-   [Server Rendering and
    Hydration](https://tanstack.com/query/latest/docs/framework/react/guides/advanced-ssr)

### React and browser performance

-   [React Profiler](https://react.dev/reference/react/Profiler)
-   [Chrome DevTools
    Performance](https://developer.chrome.com/docs/devtools/performance)
-   [Web Vitals](https://web.dev/articles/vitals)
-   [Lighthouse](https://developer.chrome.com/docs/lighthouse/overview)

### Monitoring

-   [Vercel Speed Insights](https://vercel.com/docs/speed-insights)
-   [Next.js
    Instrumentation](https://nextjs.org/docs/app/guides/instrumentation)

------------------------------------------------------------------------

## 18. Final engineering principle

**Fast systems are measured systems.**

Do not aim to make every request happen before the user asks for it. Aim
to make the right work happen at the right time:

-   Preload likely next routes, not every route.
-   Prefetch likely required data, not entire datasets.
-   Cache data according to its sensitivity and freshness requirements.
-   Render critical content first and stream the rest.
-   Keep client-side JavaScript small.
-   Optimize the actual database and network bottlenecks.
-   Preserve authorization, tenant isolation and correctness.
-   Prove every meaningful improvement with production-like
    measurements.

Use this document as the shared performance standard for every system,
and update it when the project's framework versions or architecture
change.
