# Mutation and prefetch strategy

| Operation                                               | Cache policy                                                                                                                                                           |
| ------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Customer and service edits                              | Retain request-scoped optimistic rows and guarded rollback. Reconcile matching detail from the response and refresh dependent directories, search or public catalogue. |
| Notification read state                                 | Reconcile affected flags and unread totals. Avoid restoring an older page snapshot over a newer action.                                                                |
| Enquiry notes and review status                         | Add provisional changes where a scoped response and version-aware rollback are available.                                                                              |
| Quote drafts, shares, replies and payments              | Show immediate editing and pending feedback. Apply the authoritative result after persistence. Email acceptance and delivery use provider acknowledgements.            |
| Calendar moves, bookings, holds and availability blocks | Show a provisional preview. Publish committed records and affected ranges after scheduling validation. Restore the original record or retain the draft on failure.     |
| Settings and catalogue publication                      | Reconcile the authoritative saved configuration. Refresh affected calendar, public availability and catalogue queries according to the actual change.                  |

Booking decisions and financial records remain authoritative on the server. Use request IDs, revisions or sequence guards when updating several caches. Preserve historical pricing snapshots.

Notification optimism is a view overlay over the most recent server response. A failed read-state mutation removes its pending overlay without restoring a page snapshot. Booking and enquiry schedule mutations continue to wait for authoritative confirmation. The editor sends an expected activity version on existing records, and the transaction rejects conflicting edits. Repeating a new-booking draft ID or enquiry confirmation returns the existing record. A private note uses a caller-generated request ID and preserves existing reservations.
