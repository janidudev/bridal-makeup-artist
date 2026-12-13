# Performance baseline

The baseline uses Git commit `d882e25`, a Next.js 16.5.1 production build, Chromium at 1440 × 900, and an isolated PostgreSQL 19 fixture with 1,000 historical bookings plus the standard demo records. One authenticated browser session visited each sidebar destination six times. The first click and five repeat results are recorded separately. Click times include Playwright input dispatch, route paint and the wait for a visible content marker. The five-sample p95 is the highest observed repeat result.

| Route | First visible | Repeat p50 | Repeat p95 | Requests per visit p50 |
| --- | ---: | ---: | ---: | ---: |
| Overview | 172 ms | 101.2 ms | 147.2 ms | 1 |
| Enquiries | 160 ms | 90.7 ms | 110.2 ms | 2 |
| Bookings | 153 ms | 122.2 ms | 142.8 ms | 1 |
| Calendar | 267 ms | 128.3 ms | 281.3 ms | 1 |
| Customers | 71 ms | 144.3 ms | 188.7 ms | 2 |
| Services | 104 ms | 67.6 ms | 74.3 ms | 1 |
| Availability | 113 ms | 64.2 ms | 85.3 ms | 1 |
| Website | 39 ms | 49.7 ms | 53.8 ms | 1 |
| Settings | 85 ms | 47.1 ms | 55.1 ms | 1 |
| Notifications | 37 ms | 46.7 ms | 56.1 ms | 1 |

The first Overview document recorded 501 ms TTFB, 754 ms DOMContentLoaded, 270 ms of browser script execution and 465,941 encoded JavaScript bytes. Visible Overview content took 1,462 ms in that sample. Eleven full-workspace requests were attributed to sidebar navigation, in addition to the initial read. Each workspace response contained 608,421 bytes before compression.

| Loopback API | p50 | p95 | Response bytes |
| --- | ---: | ---: | ---: |
| Public studio | 7.8 ms | 40.6 ms | 3,656 |
| Shell | 9.3 ms | 13.2 ms | 179 |
| Notification summary | 9.8 ms | 11.0 ms | 32 |
| Booking list | 19.5 ms | 30.4 ms | 7,939 |
| Customer search | 10.1 ms | 17.8 ms | 211 |
| Full workspace | 44.4 ms | 49.0 ms | 608,421 |
| Day availability | 18.8 ms | 36.9 ms | 1,200 |
| Month availability | 37.5 ms | 59.5 ms | 785 |

The isolated PostgreSQL benchmark recorded 7.7 ms median server execution for a representative full-history JSON aggregate and under 0.1 ms median for a representative bounded timestamp read. Browser and API measurements include transport and rendering related to their respective operations. A pre-existing enquiry submission error returned HTTP 503 when an adjacent booking existed, so that baseline request cannot be used as a successful latency sample.

## Live infrastructure baseline

The Vercel project executed in US East (`iad1`) during the live check. The configured Neon endpoint was in AWS `us-east-1`. The connected private Blob store is in Sydney. The Redis and QStash endpoint hostnames did not establish their data region. The available 20-minute Vercel function TTFB p95 was 1,150 ms across routes. The broader metrics window required Observability Plus.

Two Sydney HTTPS probes of `/api/studio` returned HTTP 200 in 1,999 ms and 1,710 ms, with first-byte timings of 1,978 ms and 1,692 ms. One Negombo probe returned HTTP 200 in 646 ms with first byte at 332 ms. The probes sampled different requests and do not control server warmness or establish regional percentiles. [Sydney measurements](https://api.globalping.io/v1/measurements/2fiGwbQHPwiojNQMr00021flS) · [Negombo measurement](https://api.globalping.io/v1/measurements/2oqguU1yoLmDvcTOk00021flS)

From the development workstation, the first observed Neon connection and `select 1` took 1,802 ms. Six queries over that connection took 232 to 238 ms each. PostgreSQL reported 0.019 ms execution for `select 1`. Redis ping took 704 ms on the first request and 264 to 412 ms across six subsequent requests. These are workstation round trips, and no database suspension was forced.
