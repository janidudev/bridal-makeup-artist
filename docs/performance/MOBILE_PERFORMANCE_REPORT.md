# Mobile performance report

The lab uses Chromium at 390 × 844 with 4× CPU slowdown, 80 ms of simulated network latency, 200 KB/s downstream and 93.75 KB/s upstream. This is a throttled browser emulation. Physical handset and hosted Australian network measurements require an available runner and approved staging.

## Baseline

One hundred repeat browser click-to-visible samples per route.

| Historical bookings | Bookings p95 | Calendar p95 | Overview p95 |
| ---: | ---: | ---: | ---: |
| 100 | 378.2 ms | 420.5 ms | 415.9 ms |
| 1,000 | 376.4 ms | 397.6 ms | 445.2 ms |

The mobile target is repeat p95 below 200 ms. Prior tests used the same viewport and the same throttle profile. Local API timings stay separate from browser navigation. Core Web Vitals thresholds apply to field data at the 75th percentile. [Web Vitals](https://web.dev/articles/vitals)
