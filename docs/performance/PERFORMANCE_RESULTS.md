# Performance results

## Desktop navigation

The same production-build fixture contains 1,000 historical bookings. A route's first visit is separated from subsequent visits in the same browser session. The 100 ms target is assessed against the repeat median here. A negative improvement indicates a slower median.

| Route | First before → after | Repeat p50 before → after | Repeat p95 before → after | Median improvement | Target |
| --- | ---: | ---: | ---: | ---: | --- |
| Overview | 172 → 194 ms | 101.2 → 130.5 ms | 147.2 → 148.0 ms | −29.3 ms | Missed |
| Enquiries | 160 → 223 ms | 90.7 → 85.9 ms | 110.2 → 87.0 ms | 4.8 ms | Met |
| Bookings | 153 → 104 ms | 122.2 → 130.6 ms | 142.8 → 169.2 ms | −8.4 ms | Missed |
| Calendar | 267 → 526 ms | 128.3 → 152.2 ms | 281.3 → 191.8 ms | −23.9 ms | Missed |
| Customers | 71 → 230 ms | 144.3 → 75.0 ms | 188.7 → 87.2 ms | 69.3 ms | Met |
| Services | 104 → 172 ms | 67.6 → 61.4 ms | 74.3 → 66.9 ms | 6.2 ms | Met |
| Availability | 113 → 171 ms | 64.2 → 70.8 ms | 85.3 → 86.9 ms | −6.6 ms | Met |
| Website | 39 → 59 ms | 49.7 → 51.2 ms | 53.8 → 79.4 ms | −1.5 ms | Met |
| Settings | 85 → 164 ms | 47.1 → 50.3 ms | 55.1 → 92.0 ms | −3.2 ms | Met |
| Notifications | 37 → 170 ms | 46.7 → 64.9 ms | 56.1 → 104.3 ms | −18.2 ms | Met |

Initial Overview content took 1,462 → 834 ms. TTFB was 501 → 515 ms and DOMContentLoaded was 754 → 655 ms. Encoded initial JavaScript fell from 465,941 to 296,395 bytes, a 36% reduction. Chromium script execution fell from 270 to 76 ms in those document samples. The long-task observer recorded zero entries by the sampling point in both runs.

The sidebar stayed mounted. Sidebar navigation triggered eleven full-workspace requests before and zero afterwards. The median measured resource count fell to zero for nine destinations. Notifications had a median of one. A 608,421-byte full workspace read was replaced by an 8,743-byte Overview response and a 10,269-byte Calendar response. First Calendar visits still pay for ReUI, route navigation and the first bounded query. Repeat Calendar visits can also spend time rebuilding the calendar view. The Bookings and Overview repeat medians missed the target despite zero median resource requests, so browser render and transition cost remain practical areas to profile.

## In-browser click to visible content

A separate run measured from the dispatched click inside Chromium to the frame after destination content became visible. This excludes Playwright input dispatch. It used the same desktop fixture with seven repeat clicks per route. All ten repeat medians reached 100 ms. Overview's 104 ms p95 was the only after sample above 100 ms in this run.

| Route | p50 before → after | p95 before → after |
| --- | ---: | ---: |
| Overview | 79.8 → 57.9 ms | 266.1 → 104.0 ms |
| Enquiries | 46.9 → 45.0 ms | 92.0 → 62.1 ms |
| Bookings | 99.1 → 76.1 ms | 133.7 → 84.4 ms |
| Calendar | 105.4 → 64.0 ms | 249.8 → 85.5 ms |
| Customers | 46.2 → 46.1 ms | 48.5 → 47.7 ms |
| Services | 46.1 → 43.7 ms | 100.8 → 46.3 ms |
| Availability | 48.2 → 44.6 ms | 121.5 → 46.3 ms |
| Website | 46.0 → 44.8 ms | 69.8 → 46.2 ms |
| Settings | 44.8 → 45.8 ms | 70.2 → 46.2 ms |
| Notifications | 45.9 → 45.7 ms | 66.5 → 48.8 ms |

## Interactions and API

Individual action timings are single samples. The comparison includes Playwright action dispatch and the time until the expected result is visible. Search results include the intentional 250 ms debounce.

| Interaction | Before | After | Target |
| --- | ---: | ---: | --- |
| Calendar next period | 123 ms | 97 ms | 100 ms when cached |
| Calendar cached previous period | 100 ms | 85 ms | 100 ms |
| Open calendar dialog | 99 ms | 105 ms | 50 ms |
| Close calendar dialog | 57 ms | 42 ms | 50 ms |
| Customer input feedback | 37 ms | 25 ms | 100 ms |
| Customer results after input feedback | 273 ms | 308 ms | Includes debounce |
| Booking status filter | 163 ms | 265 ms | No separate budget |
| Browser back | 33 ms | 73 ms | 100 ms |
| Browser forward | 21 ms | 45 ms | 100 ms |

| Endpoint | Before p50 / p95 | After p50 / p95 | Target |
| --- | ---: | ---: | ---: |
| Booking list | 19.5 / 30.4 ms | 16.6 / 19.3 ms | 200 ms |
| Customer search | 10.1 / 17.8 ms | 11.6 / 13.6 ms | 200 ms |
| Day availability | 18.8 / 36.9 ms | 21.6 / 34.7 ms | 500 ms |
| Month availability | 37.5 / 59.5 ms | 38.3 / 42.5 ms | 500 ms |
| Overview resource | Full workspace | 11.2 / 22.5 ms | 200 ms |
| Calendar resource | Full workspace | 11.5 / 14.2 ms | 200 ms |

One database query was eliminated from each public quote. The loopback run still showed similar median availability latency. Calendar uses one schedule read after authentication. Overview runs two independent reads in parallel after authentication. The owner check and scoped session verification remain in place. The final browser sign-in took 636 ms including password hashing. A representative indexed session lookup executed in under 0.1 ms on the local database. This does not isolate Better Auth overhead on hosted requests.

## Transaction timings

The 1,000-booking fixture recorded the successful intermediate run before batching and the final run after batching. The original baseline's enquiry returned HTTP 503, so it had no comparable successful submission or confirmation.

| Operation | Before batching | After batching | Target | Status |
| --- | ---: | ---: | ---: | --- |
| Public enquiry | 40 ms | 60 ms | 750 ms | Met |
| Enquiry confirmation | 2,282 ms | 445 ms | 750 ms | Met |
| Create booking | 2,182 ms | 303 ms | 300 ms | Missed by 3 ms |
| Reschedule booking | 346 ms | 251 ms | 300 ms | Met |

Batching removed the per-history-row service and activity writes when booking insertion shifts list positions. The same locked transaction continues to validate bookings and update reservations. The full snapshot still travels over the editor API. A bounded command endpoint is the next step for that path.

## History growth and mobile

A separate three-sample run used the new read paths at 100 and 10,000 historical bookings. All asserted sidebar visits avoided the workspace endpoint.

| History rows | Full workspace bytes | Calendar bytes | Overview bytes | Full / Calendar / Overview API p50 |
| ---: | ---: | ---: | ---: | ---: |
| 100 | 71,820 | 10,265 | 8,738 | 11.3 / 10.7 / 10.9 ms |
| 10,000 | 5,961,422 | 10,265 | 8,740 | 312.9 / 18.8 / 31.7 ms |

The representative full-history SQL aggregate took 0.9 ms median at 100 rows and 86.6 ms at 10,000. The bounded timestamp read was under 0.1 ms median at both sizes. The aggregate result is an isolated query measurement.

At 390 px with simulated 80 ms network latency and 4× CPU slowdown, all ten sidebar route checks ran. Repeat medians ranged from 111 ms for Website to 479 ms for Overview. The initial Overview took 3,447 ms to show metrics. This run included Chromium emulation and was not a physical device test.

## Remaining verification

These results are from an isolated production build. Live public network probes are in the baseline report. Hosted authenticated before-and-after timings, per-component React commit times, a forced Neon suspension test and cold versus warm Australian user percentiles remain unverified. A read and write replay against an isolated Neon branch would support the next staging comparison. The public IP probes and first observed workstation connection are recorded separately from those checks. [Baseline and live regional measurements](PERFORMANCE_BASELINE.md)
