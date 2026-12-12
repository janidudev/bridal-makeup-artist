# Backend performance measurements

The baseline used the existing local demo production build, Chromium at 1440 × 900, and five full navigations per route. Each route's first observed load is shown separately. Warm median and p95 use the four subsequent local loads. Browser cache state was left intact between navigations. The resource count includes requests observed through Navigation and Resource Timing instrumentation, and JavaScript bytes use encoded response bodies. These small samples are diagnostic and do not represent hosted latency, true infrastructure cold starts or controlled load.

| Route | First observed DCL | Warm median | Warm p95 | Resource entries | Encoded JS |
| --- | ---: | ---: | ---: | ---: | ---: |
| Public home | 1,404 ms | 34.5 ms | 54 ms | 22 | 224,044 B |
| Public booking | 378 ms | 32.5 ms | 46 ms | 24 | 278,936 B |
| Overview | 910 ms | 171.5 ms | 473 ms | 39 | 446,736 B |
| Calendar | 55 ms | 34 ms | 90 ms | 31 | 377,699 B |
| Enquiries | 32 ms | 48.5 ms | 86 ms | 39 | 327,800 B |
| Bookings | 76 ms | 42.5 ms | 50 ms | 38 | 327,800 B |

The baseline used IndexedDB. Hosted database query execution, response sizes, scheduling mutation latency and cold starts do not have a comparable baseline. Capture those with separate staging contexts and a seeded dataset. Log only route names, timings, status and byte counts. Use the same browser scenarios, viewport, dataset size and storage state for comparisons. Measure calendar period changes and booking mutation completion separately from document navigation.

## Follow-up local demo build

| Route | First observed DCL | Warm median | Warm p95 | Resource entries | Encoded JS |
| --- | ---: | ---: | ---: | ---: | ---: |
| Public home | 328 ms | 81 ms | 131 ms | 25 | 236,923 B |
| Public booking | 166 ms | 103.5 ms | 124 ms | 26 | 293,127 B |
| Overview | 609 ms | 199.5 ms | 201 ms | 45 | 465,512 B |
| Calendar | 40 ms | 87.5 ms | 133 ms | 34 | 396,479 B |
| Enquiries | 37 ms | 37 ms | 42 ms | 42 | 346,576 B |
| Bookings | 33 ms | 30 ms | 33 ms | 41 | 346,576 B |

The follow-up used the same browser script and demo data. Local test processes also ran during part of the sample. Results were mixed and JavaScript increased by 12,879 to 18,776 encoded bytes across these routes. The test cannot establish a latency improvement for the hosted backend.

The separate Neon-mode local browser check verified zero immediate catalogue reads after hydrating `/book`. With a local owner-authentication fixture, Settings also hydrated without an immediate resource request. The Enquiries screen made one client list request and no workspace request in that fixture. Diagnose this server-prefetch fallback in staging before marking authenticated hydration complete.
