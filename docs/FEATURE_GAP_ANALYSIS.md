# Feature gaps

| Gap and evidence | Impact | Priority and effort | Verification |
| --- | --- | --- | --- |
| No verified transactional provider in a deployed environment. Templates and in-app records exist. | Artists can miss time-sensitive replies, and customers may only see an on-screen acknowledgement. | P1, medium. Configure and verify provider before enabling delivery. | Confirm receipt, retries and failure status with test inboxes. |
| Production data recovery and retention are operational tasks. | Staff need a repeatable way to restore enquiries and private media. | P0 release gate, medium. Establish operating procedures. | Isolated restore with fictional data and media. |
| One artist and one business per deployment. | An agency cannot allocate independent staff, permissions or calendars. | P3 for this product, high. Defer SaaS work. | Future role, tenancy and concurrent staff schedules. |
| Manually configured travel uses estimates or artist review. | Unknown locations require follow-up. | P2, low for guidance, high for automated estimates. Keep the manual path. | Validate local studio, known-area venue and unfamiliar venue enquiries. |
| Financial data tracks known booked value. | Payments, reconciliation and paid revenue require a separate operational process. | P3, high. Defer until a pilot confirms demand. | Future reconciliation against payment and refund records. |
