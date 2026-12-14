# Performance benchmark matrix

Every figure below is generated from the raw JSON in [evidence/perf/](evidence/perf/) by `genmatrix.cjs` (not typed by hand). Harness: Playwright/Chromium, one fresh browser context per **cold** sample, one persistent session for **warm**; all values are p50 in **milliseconds** unless stated.

**What each environment is (and is not).** *Measured local*: loopback database, no network cost. *Simulated network*: Chromium CDP latency/bandwidth shaping (150 ms added latency). *Simulated remote database*: a TCP proxy that adds 120 ms each way (240 ms RTT) between the same production build and the local PostgreSQL; it models a server running next to the developer talking to Neon `us-east-1` from Sri Lanka, **not** a Vercel deployment (where the function sits next to the database). *Emulated mobile*: Chromium 390 px, touch, 4× CPU slowdown, 150 ms, 1.6 Mbps — **not a physical phone**. **Actual deployed performance and physical-device performance were not measured.** Samples per cell: 3 (A, B, C, F, G), 2 (D, E, H); small n, so treat differences under ~15 % as noise.

| Run | Environment |
| --- | --- |
| A main | main · prod · loopback DB · desktop |
| B main | main · prod · loopback DB · desktop +150 ms |
| C main | main · prod · loopback DB · mobile emu (touch, 4× CPU, 150 ms, 1.6 Mbps) |
| D main | main · prod · simulated remote DB (240 ms RTT) · desktop |
| E main | main · prod · simulated remote DB · mobile emu |
| F baseline build (pre-integration) | baseline build (pre-integration) · prod · desktop |
| G baseline build | baseline build · prod · mobile emu |
| H main | main · DEVELOPMENT server · loopback DB · desktop |

## 1. Cold click to destination ready (fresh context; empty HTTP, router and query caches)

“Ready” = destination heading and its data marker visible and no skeleton. *no hover* = pointer jumps onto the link and clicks (prefetch starts at pointer-down); *hover 300* = pointer rests 300 ms first; *touch* = real touch tap (mobile runs).

| Run · mode | Enquiries | Bookings | Calendar | Customers | Services | Availability | Website | Settings | Notifications |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| A · nohover | 84 | 106 | 504 | 97 | 137 | 130 | 98 | 360 | 117 |
| A · hover300 | 58 | 177 | 457 | 110 | 115 | 101 | 84 | 104 | 96 |
| B · nohover | 443 | 458 | 696 | 541 | 500 | 504 | 498 | 489 | 481 |
| B · hover300 | 224 | 202 | 461 | 293 | 268 | 320 | 256 | 265 | 254 |
| C · touch | 968 | 989 | 1099 | 983 | 867 | 864 | 778 | 820 | 797 |
| D · nohover | 2100 | 2179 | 2265 | 2168 | 2134 | 1878 | 1836 | 1825 | 1893 |
| D · hover300 | 1863 | 1854 | 1983 | 1926 | 1879 | 1627 | 1572 | 1584 | 1584 |
| E · touch | 2141 | 2110 | 2353 | 2111 | 2091 | 1834 | 1797 | 1835 | 1780 |
| F · nohover | 111 | 78 | 391 | 77 | 127 | 112 | 105 | 115 | 80 |
| F · hover300 | 57 | 61 | 370 | 50 | 97 | 164 | 95 | 129 | 98 |
| G · touch | 1068 | 1034 | 1107 | 942 | 913 | 967 | 771 | 788 | 749 |
| H · nohover | 318 | 381 | 607 | 390 | 277 | 301 | 455 | 306 | 334 |
| H · hover300 | 281 | 301 | 482 | 249 | 191 | 284 | 175 | 200 | 263 |

## 2. Does hover dwell time help? (cold ready p50, ms)

| Run | Route | no hover | hover 100 ms | hover 300 ms | hover 1000 ms | keyboard focus 400 ms* |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| A | Enquiries | 84 | 58 | 58 | 159 | 75 |
| A | Bookings | 106 | 64 | 177 | 118 | 126 |
| A | Calendar | 504 | 395 | 457 | 504 | 528 |
| B | Enquiries | 443 | 406 | 224 | 64 | 56 |
| B | Bookings | 458 | 419 | 202 | 60 | 64 |
| B | Calendar | 696 | 651 | 461 | 354 | 489 |
| D | Enquiries | 2100 | 2117 | 1863 | 1204 | 75 |
| D | Bookings | 2179 | 2140 | 1854 | 1205 | 121 |
| D | Calendar | 2265 | 2203 | 1983 | 1248 | 487 |
| H | Enquiries | 318 | 414 | 281 | 347 | 308 |
| H | Bookings | 381 | 333 | 301 | 252 | 301 |
| H | Calendar | 607 | 578 | 482 | 537 | 487 |

\* The keyboard scenario waits for in-flight requests to finish (up to 3 s) before pressing Enter, so it measures "prefetch fully completed", not realistic typing speed; on the remote-DB run it therefore shows the best case.

## 3. Warm navigation (route visited before; same session)

| Run · mode | Overview | Enquiries | Bookings | Calendar | Customers | Services | Availability | Website | Settings | Notifications |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| A · nohover | 44 | 33 | 70 | 146 | 58 | 36 | 50 | 36 | 29 | 35 |
| A · hover300 | 129 | 22 | 65 | 122 | 53 | 32 | 49 | 29 | 24 | 21 |
| B · nohover | 98 | 79 | 73 | 90 | 57 | 33 | 59 | 31 | 30 | 23 |
| B · hover300 | 108 | 78 | 68 | 88 | 57 | 32 | 52 | 36 | 27 | 22 |
| C · touch | 259 | 132 | 146 | 217 | 110 | 87 | 115 | 72 | 90 | 41 |
| D · nohover | 95 | 76 | 33 | 48 | 54 | 26 | 25 | 35 | 25 | 24 |
| D · hover300 | 29 | 73 | 29 | 84 | 31 | 28 | 38 | 31 | 22 | 26 |
| E · touch | 223 | 159 | 143 | 227 | 95 | 62 | 90 | 73 | 57 | 33 |
| F · nohover | 69 | 81 | 69 | 103 | 61 | 33 | 54 | 31 | 29 | 25 |
| F · hover300 | 101 | 45 | 76 | 122 | 18 | 31 | 55 | 34 | 29 | 23 |
| G · touch | 303 | 183 | 154 | 224 | 142 | 121 | 119 | 74 | 73 | 43 |
| H · nohover | 224 | 134 | 117 | 107 | 70 | 82 | 84 | 69 | 64 | 54 |
| H · hover300 | 161 | 220 | 207 | 151 | 134 | 165 | 185 | 164 | 159 | 134 |

## 4. Direct URL load and refresh (new document)

Direct = fresh context, `goto` until content ready (ms) / document TTFB (ms) / JavaScript transferred (KB). Refresh = reload with warm HTTP cache.

| Run | Overview | Enquiries | Bookings | Calendar | Customers | Services | Availability | Website | Settings | Notifications |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| A direct ready | 121 | 302 | 310 | 412 | 291 | 271 | 281 | 274 | 286 | 363 |
| A direct TTFB | 32 | 14 | 17 | 16 | 14 | 14 | 16 | 14 | 15 | 22 |
| A direct JS KB | 300 | 338 | 338 | 349 | 338 | 338 | 338 | 338 | 338 | 338 |
| A refresh | 150 | 146 | 118 | 187 | 103 | 105 | 113 | 101 | 106 | 102 |
| B direct ready | 249 | 1435 | 1438 | 1414 | 1424 | 1425 | 1384 | 1378 | 1391 | 1389 |
| B direct TTFB | 152 | 152 | 152 | 152 | 152 | 152 | 152 | 152 | 152 | 152 |
| B direct JS KB | 0 | 338 | 338 | 349 | 338 | 338 | 338 | 338 | 338 | 338 |
| B refresh | 345 | 570 | 639 | 619 | 597 | 582 | 616 | 569 | 620 | 646 |
| C direct ready | 636 | 3956 | 3864 | 4438 | 3774 | 3821 | 3828 | 3573 | 3664 | 3681 |
| C direct TTFB | 152 | 152 | 152 | 152 | 152 | 152 | 152 | 152 | 152 | 152 |
| C direct JS KB | 11 | 338 | 338 | 349 | 338 | 338 | 338 | 338 | 338 | 338 |
| C refresh | 568 | 1087 | 1017 | 1043 | 965 | 840 | 910 | 824 | 854 | 812 |
| D direct ready | 2175 | 4480 | 4424 | 4628 | 4157 | 4124 | 3955 | 4060 | 4092 | 3867 |
| D direct TTFB | 2070 | 1778 | 1788 | 1787 | 1751 | 1759 | 1763 | 1784 | 1780 | 1775 |
| D direct JS KB | 300 | 338 | 338 | 349 | 338 | 338 | 338 | 338 | 338 | 338 |
| D refresh | 2228 | 4125 | 3991 | 3972 | 3933 | 4017 | 3790 | 3743 | 3679 | 3639 |
| E direct ready | 2464 | 7384 | 7290 | 7324 | 7191 | 7108 | 6836 | 6760 | 6872 | 6926 |
| E direct TTFB | 2014 | 1756 | 1773 | 1759 | 1761 | 1763 | 1780 | 1783 | 1780 | 1802 |
| E direct JS KB | 4 | 338 | 338 | 349 | 338 | 338 | 338 | 338 | 338 | 338 |
| E refresh | 2439 | 4385 | 4476 | 4388 | 4345 | 4253 | 4102 | 4018 | 4016 | 3978 |
| F direct ready | 108 | 291 | 294 | 326 | 280 | 250 | 254 | 245 | 249 | 277 |
| F direct TTFB | 21 | 15 | 14 | 13 | 14 | 13 | 12 | 14 | 13 | 13 |
| F direct JS KB | 300 | 338 | 338 | 349 | 338 | 338 | 338 | 338 | 338 | 338 |
| F refresh | 142 | 184 | 134 | 157 | 117 | 116 | 127 | 111 | 113 | 115 |
| G direct ready | 653 | 3982 | 4018 | 4515 | 3852 | 3817 | 3832 | 3702 | 3750 | 3570 |
| G direct TTFB | 152 | 152 | 152 | 152 | 152 | 152 | 152 | 152 | 152 | 152 |
| G direct JS KB | 11 | 338 | 338 | 349 | 338 | 338 | 338 | 338 | 338 | 338 |
| G refresh | 593 | 1071 | 1018 | 1145 | 956 | 907 | 934 | 877 | 842 | 827 |
| H direct ready | 343 | 745 | 743 | 817 | 643 | 659 | 716 | 622 | 631 | 624 |
| H direct TTFB | 176 | 131 | 135 | 115 | 111 | 125 | 136 | 128 | 140 | 130 |
| H direct JS KB | 137 | 1544 | 1544 | 1584 | 1544 | 1544 | 1544 | 1544 | 1544 | 1544 |
| H refresh | 393 | – | 513 | 451 | – | 365 | 593 | – | – | 399 |

## 5. Cold navigation phases (no hover / touch), ms after the click

Feedback = first paint after any DOM change on the link or in main; commit = URL changes; skeleton = first visible loading skeleton (– = none); ready = content and data visible.


**Run A main · prod · loopback DB · desktop** (nohover)

| Phase | Enquiries | Bookings | Calendar | Customers | Services | Availability | Website | Settings | Notifications |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| feedback | 92 | 114 | 115 | 103 | 142 | 132 | 108 | 76 | 120 |
| commit | 54 | 72 | 79 | 77 | 119 | 105 | 77 | 49 | 87 |
| skeleton | – | – | 95 | – | – | – | – | 61 | – |
| ready | 84 | 106 | 504 | 97 | 137 | 130 | 98 | 360 | 117 |

**Run B main · prod · loopback DB · desktop +150 ms** (nohover)

| Phase | Enquiries | Bookings | Calendar | Customers | Services | Availability | Website | Settings | Notifications |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| feedback | 451 | 463 | 375 | 547 | 507 | 509 | 506 | 496 | 484 |
| commit | 409 | 424 | 352 | 506 | 479 | 470 | 453 | 454 | 429 |
| skeleton | – | – | 368 | – | – | – | – | – | – |
| ready | 443 | 458 | 696 | 541 | 500 | 504 | 498 | 489 | 481 |

**Run C main · prod · loopback DB · mobile emu (touch, 4× CPU, 150 ms, 1.6 Mbps)** (touch)

| Phase | Enquiries | Bookings | Calendar | Customers | Services | Availability | Website | Settings | Notifications |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| feedback | 1006 | 1020 | 547 | 1012 | 888 | 881 | 793 | 836 | 808 |
| commit | 756 | 794 | 427 | 827 | 750 | 736 | 705 | 727 | 665 |
| skeleton | – | – | 511 | – | – | – | – | – | – |
| ready | 968 | 989 | 1099 | 983 | 867 | 864 | 778 | 820 | 797 |

**Run E main · prod · simulated remote DB · mobile emu** (touch)

| Phase | Enquiries | Bookings | Calendar | Customers | Services | Availability | Website | Settings | Notifications |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| feedback | 735 | 723 | 514 | 763 | 762 | 741 | 780 | 753 | 755 |
| commit | 640 | 635 | 427 | 682 | 676 | 653 | 698 | 672 | 641 |
| skeleton | 719 | 707 | 498 | 741 | 745 | 727 | 763 | 732 | 733 |
| ready | 2141 | 2110 | 2353 | 2111 | 2091 | 1834 | 1797 | 1835 | 1780 |

## 6. First-visit weight and requests after the click (cold, no hover / touch)

JS = encoded KB first requested *after* the click (hover-warmed runs show 0 because the chunk was already fetched); API KB = `/api/admin` responses; requests = all requests starting after the click (route prefetch for linked public pages shows up as `rsc`).

| Route | JS KB (A) | API KB (A) | requests after click (A) | duplicate API calls (A) | JS KB (H dev) | requests after click (H dev) |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Enquiries | 50 | 1 | 2 | 0 | 132 | 1 |
| Bookings | 50 | 0.9 | 0 | 0 | 132 | 1 |
| Calendar | 12 | 10 | 0 | 0 | 65 | 1 |
| Customers | 50 | 0.5 | 0 | 0 | 132 | 1 |
| Services | 50 | 0.3 | 0 | 0 | 132 | 1 |
| Availability | 50 | 0.7 | 0 | 0 | 132 | 1 |
| Website | 50 | 1 | 0 | 0 | 132 | 1 |
| Settings | 50 | 0.7 | 2 | 0 | 132 | 1 |
| Notifications | 50 | 0.3 | 0 | 0 | 132 | 1 |

## 7. History navigation and rapid clicking

| Run | back→list | back→Overview | forward→list | forward→bookings | rapid-click runs ending on the right route |
| --- | ---: | ---: | ---: | ---: | --- |
| A | 100 | 87 | 23 | 21 | 3/3 (844 ms, 857 ms, 814 ms) |
| B | 88 | 50 | 33 | 32 | 3/3 (1043 ms, 824 ms, 842 ms) |
| C | 167 | 247 | 131 | 136 | 3/3 (2026 ms, 1928 ms, 2029 ms) |
| D | 38 | 58 | 42 | 38 | 3/3 (2791 ms, 842 ms, 859 ms) |
| E | 181 | 214 | 135 | 134 | 3/3 (3680 ms, 1809 ms, 1830 ms) |
| F | 104 | 164 | 102 | 102 | 3/3 (1141 ms, 849 ms, 941 ms) |
| G | 186 | 242 | 144 | 148 | 3/3 (1882 ms, 1973 ms, 2105 ms) |
| H | 83 | 92 | 45 | 48 | 1/1 (942 ms) |

## 8. API latency and SQL statements per request

Loopback vs simulated 240 ms-RTT database, p50 of 5 calls, plus the response size.

| Endpoint | bytes | local ms | remote-DB ms | ≈ sequential round trips |
| --- | ---: | ---: | ---: | ---: |
| shell | 180 | 7 | 1768 | 7.3 |
| notification summary | 76 | 8 | 1796 | 7.5 |
| dashboard (Overview) | 24326 | 11 | 2048 | 8.5 |
| calendar month | 36804 | 11 | 2046 | 8.5 |
| enquiries list | 8430 | 8 | 2042 | 8.5 |
| bookings list | 8051 | 8 | 2038 | 8.5 |
| enquiry detail | 25308 | 14 | 2558 | 10.6 |
| booking detail | 25298 | 12 | 2551 | 10.6 |
| customers list | 3600 | 10 | 2054 | 8.5 |
| services list | 969 | 6 | 2018 | 8.4 |
| customer record | 2969 | 6 | 2515 | 10.5 |
| configuration: settings | 1292 | 6 | 1790 | 7.4 |
| configuration: availability | 1292 | 6 | 1764 | 7.3 |
| configuration: website | 1990 | 6 | 1781 | 7.4 |
| notifications list | 730 | 7 | 1782 | 7.4 |
| global search | 1923 | 9 | 2047 | 8.5 |

Exact SQL statements per request (fixture log with `log_statement=all`): 

| Request | statements |
| --- | ---: |
| document GET /admin (HTML, layout+Overview) | 8 |
| document GET /admin/enquiries (HTML) | 6 |
| GET /api/admin/shell | 4 |
| GET /api/admin/notifications?summary=1 | 5 |
| GET /api/admin/schedule/dashboard | 5 |
| GET /api/admin/schedule/calendar | 4 |
| POST /api/admin/appointments/enquiries (list) | 4 |
| POST /api/admin/appointments/bookings (list) | 4 |
| GET enquiry detail | 5 |
| POST /api/admin/directory/customers | 4 |
| POST /api/admin/directory/services | 4 |
| GET configuration/settings | 4 |
| GET notifications list | 5 |

Statements for one **write** including the follow-up refetch burst:

| Write | statements |
| --- | ---: |
| Approve enquiry (mtx-e-5) | 78 |
| Add internal note (mtx-e-6) | 22 |
| Mark one notification read | 35 |
| Save settings (artist name) | 26 |
