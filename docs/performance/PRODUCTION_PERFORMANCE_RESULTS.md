# Production performance results

These are production-build results against a disposable loopback PostgreSQL 19 database with fictional records. They do not establish deployed latency. Browser timing starts at captured click and ends on the frame after the route heading and populated content become visible. Each warm result contains 100 repeats after the first visit. The loopback HTTP figures measure server processing plus local HTTP overhead. The mobile browser alone receives throttling. The fixture's APIRequestContext and SQL plan calls run without that network emulation.

## Desktop baseline

| Historical bookings | Bookings p95 | Calendar p95 | Overview p95 |
| ---: | ---: | ---: | ---: |
| 100 | 132.8 ms | 132.9 ms | 127.7 ms |
| 1,000 | 160.3 ms | 206.2 ms | 178.1 ms |

At 1,000 rows, loopback API p95 was 14.0 ms for the bookings list, 11.7 ms for the calendar window and 16.6 ms for the dashboard. The persistent shell remained mounted, and these views made zero full-workspace requests during normal navigation. Measured browser heap use in the 1,000-row desktop run varied from approximately 15 MiB to 33 MiB and ended at 24 MiB. Snapshots include normal garbage-collection variation. They do not establish retained heap or a leak.

The harness records first-visit and repeat timings, incremental JavaScript bytes, main-thread signals, heap and DOM checkpoints. Failed and rate-limited API responses are reported separately from successful latency samples.
