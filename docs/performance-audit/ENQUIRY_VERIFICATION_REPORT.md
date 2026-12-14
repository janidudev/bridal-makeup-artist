# Enquiry LB-A66C7D verification

Read-only investigation of the production database, 13 December 2026. **Nothing was modified, deleted, cancelled or created.** No personal information appears in this report; personal fields were compared inside the query and only yes/no results or one-way hashed tags (not reversible, local to this analysis) were printed.

## Conclusion

| Question | Answer |
| --- | --- |
| Was `LB-A66C7D` created by an E2E test run? | **No, with high confidence.** Four independent signals contradict it (below). |
| Was it created by any of my Playwright scripts or benchmarks? | **No.** None of them submit the enquiry form, and the benchmark uses its own throwaway database. |
| Who created it? | **Unknown beyond this:** the submitter used the same contact details as enquiry `LB-C9AC5D`, which was created 15.5 hours earlier and then worked by hand in the admin. The data cannot show whether that person is the studio owner testing or a real customer. |
| Were duplicate test enquiries created? | **No.** The database holds exactly three enquiries; none are test-domain, none were created during any E2E run. |

Classification: **not an E2E artifact; submitter identity unknown (consistent with the same person who made `LB-C9AC5D`).**

## The record (non-personal fields only)

| Field | Value |
| --- | --- |
| Created | 2026-12-13 16:14:14 UTC (21:44:14 IST) |
| Status / kind | `New`, enquiry; one activity entry ("Enquiry received"), never edited |
| Event | Special occasion, studio location, 23 December 2026 (9 days after creation), a start slot was chosen |
| Services | Signature Bridal Makeup × 1 |
| Notes / requirements / photos | none |
| Request id | present and identical in the row and in the record (normal public-form submission) |
| Source / user agent / IP | **Not stored anywhere.** The schema has no source field, and the application deliberately keeps no IP or user agent, so origin cannot be read from the record |
| Email outbox | two notification rows, both `pending` with 0 attempts, created at 16:14:11 UTC |

## Evidence against an E2E origin

| Signal | E2E behaviour (from `tests/e2e/*.spec.ts`) | This record |
| --- | --- | --- |
| Event date | Every submitting test uses **today (Sydney) + 44 or 45 days** (about 26–27 January 2027) | 23 December 2026, **9 days** out |
| Contact details | Fixed fixtures: `design-review@example.com` / "Design Review" / phone `0412 567 000`, or `*@example.com` addresses | Email is not a test domain; name and phone match none of the fixtures |
| Customer | Each test run would create or match its own fixture customer | **Shares one customer record** (identical email, phone and name tags) with `LB-C9AC5D`, which the owner then handled manually (quote draft saved, review started, enquiry edited) |
| Services | Demo-mode service names (e.g. "Bridal hair & makeup", "Bridesmaid makeup") that do not exist in the live catalogue, so those flows cannot complete against live data | A single live service, selected normally |

## Timeline against every E2E execution on the live-mode server

All times IST (UTC+5:30). Playwright artifacts are overwritten by later runs, so earlier run times come from file modification times and my session record.

| When (IST) | Event | Could it have created the record? |
| --- | --- | --- |
| After 19:57 | Three runs of `enquiry-v2.spec.ts` against the live-mode dev server during the time-picker work (exact times not recorded; before the evidence copied at 21:29) | No. Those tests failed before reaching submission, use dates 44 days out, and are at least 1.5 hours before the record |
| 21:29–21:33 | Audit measurements and documents written (file times); no e2e | No |
| **21:44:14** | **Record created** | n/a |
| 22:02–22:22 | Full 50-test suite against the live-mode server (49 failed on login and timeouts, none reached an enquiry submission) | No. Started 18 minutes **after** the record. The live database showed **no** appointments or customers created between 16:25 and 16:54 UTC |
| 22:35 onward | All later E2E runs used a demo-mode production build with every database and secret variable blanked, so they cannot reach the database | No |

No E2E execution overlaps 21:44 IST.

## Duplicates and other records (context)

- Enquiries in the database: **3**, belonging to **2** customers. Customers with a test-domain email: **0**.
- Created between 16:00 and 16:30 UTC: **1** (this record).
- `LB-C9AC5D` (13 Dec 00:40 UTC) and `LB-A99259` (13 Dec 11:46 UTC) both contain the studio's own `test123` service, which indicates manual testing by someone with access to the admin catalogue. Neither matches any E2E fixture.

## Limits of this investigation
- The platform's request logs (which would show the user agent and IP of the submitting request) were not accessible from here.
- The earlier three E2E runs have no recorded start time. Their exclusion rests on the date and fixture mismatches, not on timing alone.
- "Same contact as `LB-C9AC5D`" shows the same person, not that the person is the owner.

## Incidental observation (not investigated)
All three enquiries have notification emails stuck as `pending` with 0 attempts. Either the email provider key or the background dispatch is not configured in the environment that created them. Worth checking separately; it is unrelated to this question.

## Recommendation
Ask whoever uses that contact whether they submitted a test enquiry for 23 December at about 21:44 IST on 13 December. If yes, the studio owner can cancel or delete it from the admin. I did not, and will not without instruction.
