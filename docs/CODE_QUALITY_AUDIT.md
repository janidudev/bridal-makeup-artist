# Code quality audit

**P2 · Verified · Low complexity · Addressed.** The per-day quote and monthly calendar needed the same travel eligibility logic. Keeping separate area and estimate checks could let a green date produce zero suggested times. `src/lib/schedule.ts` now shares the predicate. Both use the existing schedule evaluator. `tests/scheduling.test.ts` covers the review state and time classification.

**P2 · Verified · Medium complexity.** `src/features/admin/appointments.tsx` combines list, detail and editor concerns. The large module adds review cost and increases the scope of regressions when a field changes. Split those views only when changing their behaviour, keeping form defaults and domain commands shared. Verify with the booking lifecycle, customer-history and calendar browser tests.

Strict TypeScript, ESLint and Vitest are the current static and domain checks. Playwright runs against the built app for release verification.
