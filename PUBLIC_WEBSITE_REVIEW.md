# Bridal Studio V2 website review

The landing page contains the header, hero, studio facts, services, portfolio, artist introduction, bridal experience, testimonials, enquiry, FAQ, closing call to action and footer. The full portfolio route uses the same gallery and includes studio uploads. The two hero portraits appear only in the hero. Thirty stock assets are catalogued in ASSET_MANIFEST.md.

The demo identifies stock photography as editorial inspiration and fictional reviews as demonstration content. Live reviews come from the studio’s published website records. Model and property releases were not available from the stock source pages.

The embedded form and /book share the event, services, location and contact steps, followed by review and a receipt. Exact availability requires the chosen services and location. Undecided and approximate locations are sent for manual review. The artist must confirm a location before placing a hold or accepting the enquiry. See docs/ENQUIRY_ENGINE_V2.md for the current wizard verification.

A production build connected to an isolated native PostgreSQL database with 100 historical records. Chromium obtained an authoritative time, received an injected 503 during submission, and retried successfully against the real handler. The database contained one enquiry and one email outbox job each for the customer and artist. This was a loopback test. Hosted Neon, QStash and Resend delivery remain unverified.

The production-build Chromium regression suite passed all 32 tests, including embedded booking, published content edits, blocked-date recovery and mobile navigation. The unit and integration suite passed 45 tests. Lint and the production build passed.

## Browser and performance measurements

Chromium rendered the production build at desktop, tablet and phone sizes. Every viewport fit without horizontal overflow and the gallery worked by keyboard with no captured hydration or runtime errors. The 390 px probe used reduced motion, 4× CPU throttling, 80 ms simulated latency and a 200 KiB/s download limit.

| Width | LCP | Layout shift | Slowest observed interaction | Initial requests | Transfer |
| --- | ---: | ---: | ---: | ---: | ---: |
| 1920 px | 204 ms | 0 | 48 ms | 35 | 794 KiB |
| 1440 px | 188 ms | 0 | 48 ms | 36 | 641 KiB |
| 768 px | 168 ms | 0 | 72 ms | 37 | 550 KiB |
| 390 px, throttled | 1,316 ms | 0 | 120 ms | 24 | 449 KiB |

Metrics are single local Chromium runs against a warmed image cache with a fresh browser context for each width. The first 1920 px run included image processing and observed 1,384 ms LCP. The interaction sample covers gallery opening, dismissal and FAQ clicks. Field INP and hosted performance still require measurement.

Desktop and mobile recordings are in test-results/bridal-v2. The same directory contains viewport screenshots and raw measurements.
