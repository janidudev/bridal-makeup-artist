# Query cache strategy

Keep the single browser QueryClient, request-local server hydration and owner-scoped private keys. Each prefetch caller and destination must use the same key factory, filters and request function.

| Resource                                           | Initial freshness |
| -------------------------------------------------- | ----------------- |
| Dashboard and booking counts                       | 30 seconds        |
| Calendar by owner and local month                  | 25 seconds        |
| Enquiry and booking lists                          | 30 seconds        |
| Customer lists and customer or service details     | 60 seconds        |
| Owner quote                                        | 15 seconds        |
| Services lists, configuration and public catalogue | 5 minutes         |
| Notification summary and list                      | 20 seconds        |
| Public availability                                | 3 seconds         |

Serve a fresh hit without a data request. Let existing stale data render while it revalidates. Use the destination's loading or retry state on misses. Keep existing retention initially and bound the number of speculative jobs. Do not store private payloads on disk. On logout or owner change, discard pending speculative work and clear private caches. A private link and its response must stay separate from the owner quote cache.

Appointment details use `["admin", owner, kind, "detail", id, day, customer]` with 30 seconds of freshness and five minutes of inactive retention. The day and customer parameters are populated only for a new booking. The bounded customer picker uses `["admin", owner, "customers", "booking-options", search]` and a 200 ms input debounce. Quote reads seeded from an enquiry detail retain the detail query's update timestamp. A private note updates matching activity without rewinding longer cached histories, then invalidates details for reconciliation across tabs.
