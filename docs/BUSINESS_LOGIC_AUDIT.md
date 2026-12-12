# Business logic audit

**P1 · Verified · Addressed · Low complexity.** `evaluate` previously compared the service start with the clock before assembling travel and preparation. A future appointment could therefore require the artist to leave before now. The scheduler now validates the first operational segment. Verify in `tests/scheduling.test.ts` with a same-day mobile appointment and an earlier departure.

**P1 · Verified · Addressed · Low complexity.** The prior overview added starting and custom quote amounts into the total. It could overstate known booking value. `overview-data.ts` now counts confirmed and completed bookings in the selected period, using fixed prices or an explicitly agreed amount plus the recorded travel charge. The label is Booked value. Verify an unagreed starting price contributes zero and an agreed price contributes its recorded amount.

**P2 · Verified · Addressed · Medium complexity.** The public calendar previously lacked date-level feedback. Monthly results now distinguish days with starts, days with few starts, days filled by reservations, days that do not fit and requests needing review. Fixed bridal deadlines produce one proposed start or a review path. Compare against ordinary slot suggestions, blocked time and an unrecognised mobile address in Vitest and Playwright.

**P1 · Potential risk · Medium complexity.** A predecessor removal, hold expiry or travel estimate change may shift a later appointment's travel. Local tests cover several transitions, but a pilot should exercise changed settings, removal and expiry with adjacent blocks, overnight work and two clients. Review any differences between the repository and the in-browser workflow before live use.
