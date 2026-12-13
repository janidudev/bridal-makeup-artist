# Predictive prefetch performance test results

## Before implementation

Measured the current working tree in a Next.js 16.5.1 production build, Chromium at 1440 × 900 and a disposable PostgreSQL 19 fixture with 1,000 fictional historical bookings. Each destination has one first visit and five repeat visits. First visit timing includes Playwright dispatch and visibility. Repeat timing measures browser click to visible content. With five repeats, p95 and p99 are both the largest observed repeat.

| Destination   | First visible | Repeat p50 | Repeat p95 | Repeat p99 |
| ------------- | ------------: | ---------: | ---------: | ---------: |
| Enquiries     |        252 ms |    46.1 ms |    46.8 ms |    46.8 ms |
| Bookings      |        105 ms |    63.6 ms |    64.3 ms |    64.3 ms |
| Calendar      |        153 ms |    63.3 ms |    63.5 ms |    63.5 ms |
| Customers     |         81 ms |    46.0 ms |    47.0 ms |    47.0 ms |
| Services      |         73 ms |    45.7 ms |    46.3 ms |    46.3 ms |
| Availability  |         95 ms |    46.6 ms |    47.5 ms |    47.5 ms |
| Website       |         55 ms |    46.1 ms |    46.5 ms |    46.5 ms |
| Settings      |         59 ms |    46.5 ms |    47.2 ms |    47.2 ms |
| Notifications |         56 ms |    46.5 ms |    47.2 ms |    47.2 ms |
| Overview      |         83 ms |    48.2 ms |    52.5 ms |    52.5 ms |

The benchmark's sidebar checks passed with zero full-workspace requests. The full-workspace endpoint returned 608,421 bytes in a separate probe. Initial dashboard visibility took 898 ms and transferred 299,573 encoded JavaScript bytes in one sample.

A separate intent probe recorded one Services list API request and one App Router prefetch before clicking after either hover or keyboard focus. An isolated touch pointer-down started neither request. Hovering the Services edit link started a route request, while the bounded service-record API call started only after clicking. Each trigger was observed once, so these are behavioural checks rather than hit-rate estimates.

The previous throttled run used 390 px Chromium, 4× CPU slowdown and 80 ms simulated network latency. Median repeat browser paint was 253 ms on Overview, 235 ms on Calendar and 275 ms on Bookings. These are historical baseline observations from the current application architecture. [Previous performance review](APPLICATION_PERFORMANCE_REVIEW.md)

## After approval

Run a matched production benchmark with speculation enabled and disabled. Measure cold and repeat navigation, hover-to-ready duration, route and query hits, consumption of speculative responses, transferred bytes, concurrent work, first feedback, provisional render, server acknowledgement and background refresh separately. Report p50, p95, p99 and sample counts. Target p95 under 50 ms for immediate feedback and under 100 ms for cached interactions and eligible provisional renders.

Cover hover, keyboard, touch, direct clicks, fresh and stale data, deduplication, failed prefetch, slow connections, disabled speculation, adjacent calendar dates, logout during queued work, concurrent edits, rollback and conflicting booking attempts. After-change measurements follow implementation approval.

### Desktop production-build fixture

Chromium 1440 × 900 and PostgreSQL 19 on loopback with 1,000 historical bookings. There were 100 visits per destination, including 99 repeats. The table uses browser click-to-visible-content for repeats and pre-dispatch Playwright timing for the first visit. This run predates the restoration of explicit calendar-chunk warming and the addition of notification-list warming.

| Destination | First visible | Repeat p50 | Repeat p95 | Repeat p99 |
| --- | ---: | ---: | ---: | ---: |
| Enquiries | 217 ms | 47.3 ms | 68.0 ms | 76.5 ms |
| Bookings | 90 ms | 71.9 ms | 116.9 ms | 138.8 ms |
| Calendar | 385 ms | 91.0 ms | 136.1 ms | 157.9 ms |
| Customers | 84 ms | 46.0 ms | 57.3 ms | 64.6 ms |
| Services | 93 ms | 43.7 ms | 58.1 ms | 59.3 ms |
| Overview | 86 ms | 86.2 ms | 136.6 ms | 161.5 ms |

All sidebar navigation checks recorded zero workspace downloads. The Enquiries first visit was 35 ms faster than the five-repeat baseline, while the Calendar first visit was slower. Bookings, Calendar and Overview missed the 100 ms repeat p95 target. The Enquiries, Bookings and Calendar endpoints had low loopback API tail latencies, so the results warrant further browser profiling. The measurements do not isolate a single cause for the remaining delays.

| Authenticated API | Response bytes | p50 | p95 | p99 | Requests |
| --- | ---: | ---: | ---: | ---: | ---: |
| Enquiry detail | 7,874 | 10.8 ms | 12.3 ms | 13.0 ms | 100 |
| Booking detail | 7,724 | 10.3 ms | 11.9 ms | 12.5 ms | 100 |
| Legacy workspace | 608,421 | 33.7 ms | 38.2 ms | 39.2 ms | 100 |

The local keyboard-intent probe reached the detail response after 62 ms. It recorded exactly one detail request through navigation and zero workspace requests. The fixture also verified that an anonymous browser received 401 and simultaneous resubmission of one note request produced one activity entry.

The 100-sample API run reached the durable availability lookup limit. Its late monthly availability samples include HTTP 429 responses and cannot establish successful availability latency. The harness now caps the two public availability probes at 65 requests each per fixture to stay below the shared quota.

### Throttled mobile fixture

Chromium 390 × 844 with 4× CPU slowdown and 80 ms network latency. Twelve visits per route gave eleven repeat samples. The new table layout mounts only the matching desktop or mobile representation after hydration. Browser timing still missed the 100 ms target for the three main operational pages. A Playwright trace was captured during this run.

| Destination | Repeat p50 | Repeat p95 |
| --- | ---: | ---: |
| Bookings | 253.2 ms | 368.6 ms |
| Calendar | 318.0 ms | 438.4 ms |
| Overview | 337.7 ms | 471.3 ms |

The separate touch pointer-down probe measured 223 ms to the detail response under the same throttling. Exactly one detail request served both prefetch and navigation. The authenticated enquiry page also reused the seeded quote state and recorded zero workspace downloads during this probe.

The 100 ms target remains open. These runs profile browser navigation and network behaviour. React commit-level profiling, cache consumption telemetry, and an Australian regional comparison are still pending.

### Matched desktop comparison

The same application source was built with speculation enabled and disabled. Both runs used Chromium at 1440 × 900, PostgreSQL 19 on loopback, 1,000 historical bookings, and twelve visits per destination. Results represent eleven repeated click-to-visible-content samples per case. There were zero workspace fetches during standard sidebar navigation in both builds.

| Destination | First enabled | First disabled | Repeat p95 enabled | Repeat p95 disabled |
| --- | ---: | ---: | ---: | ---: |
| Enquiries | 265 ms | 327 ms | 71.9 ms | 90.4 ms |
| Bookings | 88 ms | 104 ms | 125.2 ms | 143.8 ms |
| Calendar | 142 ms | 159 ms | 115.8 ms | 253.1 ms |
| Customers | 86 ms | 85 ms | 74.7 ms | 83.9 ms |
| Overview | 86 ms | 88 ms | 147.6 ms | 210.4 ms |
| Notifications | 56 ms | 57 ms | 48.0 ms | 54.9 ms |

The restored Calendar chunk warming reduced the first observed Calendar visit compared with the earlier 385 ms run. Bookings, Calendar and Overview still exceeded the 100 ms repeat p95 target. The paired run is a local comparison, with too few samples to establish stable p99 latency.

The final authenticated desktop probe measured 65 ms from focus to the enquiry-detail response. Navigation reused that response. The probe then saved the review through the scoped command, replayed a private note, and submitted two manual bookings for the same slot against native PostgreSQL. One contender succeeded, replaying the winning request returned the same booking, and the database contained reservations for exactly one contender. The concurrent request pair settled in 322 ms in this one trial. Subsequent cache reconciliation issued additional scoped reads. The workflow issued zero full-workspace requests.

The final 390 px touch probe passed the same authenticated workflow and native PostgreSQL assertions. Touch intent to detail response took 232 ms under throttling and the concurrent request pair settled in 405 ms. The browser trace is recorded in `test-results/predictive-prefetch/mobile-intent-trace.zip`.
