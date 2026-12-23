# Operations module - API validation report (23 Dec 2026)

Company DMC, API https://pilottest.runasp.net, signed in as the company admin.
Spec: `tests/api/operations/api-operations-validation.spec.ts` (45 tests, groups S, A-G) + `api-operations-cleanup.spec.ts`.
Split agreed with the screens session: this run did the API with its own "(API)" records only; screens were tested by the "Operation module testing" session.

## Result
- 45 tests. In each group's last run, only the tests whose titles carry an open PAPI key failed. Every other test passed. The groups were run separately; no full run was done after the clean-up, because the clean-up switched the test people off.
- 11 new bugs raised: PAPI-189 .. PAPI-199 (3 High, 6 Medium, 2 Low). Records list and bug list: README.md.
- Everything created was switched off / cancelled / discarded at the end.

## Per group
| Group | What | Outcome |
|---|---|---|
| S | 6 people/vehicles, driver->car link, 2 realistic bookings (Lindqvist 000822, Tanaka 000823), own chauffeur type | OK; found PAPI-190 (lines without city/supplier) |
| A | Vehicle categories, teams, assignment rules, allowance rates, settings, time zones | Mostly correct validation; PAPI-189 (rule test 500), PAPI-194, PAPI-195, PAPI-196 |
| B | Assignments: candidates, assign, clash + override reason, stale version 409, apply, reviewed, notify refusals | Clash detection, override, 409 and checks work; PAPI-191 (duty sheet 500), PAPI-192 (apply 500), PAPI-193 (other day) |
| C | Equipment: own First Aid Kit type, issue -> transfer -> return, history, held-by, bad input | Works; equipment kept out of run-sheet columns and assignment; PAPI-197 (future date) |
| D | Bulk service update, reprice, close/reopen, reservation upload | Works. Refusals come as per-row outcomes (Conflict / Skipped) with HTTP 200. Close refuses future trips ("Not travelled yet"). Upload: all 8 bad rows get their own reason; one good row made 000826 with city + supplier set; csv / PDF / empty refused |
| E | Allowance sheet for Omar Farouk (API) only: build, edit, recalculate, approve, statements, discard | Build / edit / recalculate correct (125 + 25 + 10 = 160); PAPI-198 (negative pay). Approve needs the separate "Approve allowances" right (operations.approveallowances), which the admin login does not have, so approve was refused 403 (by design). Statements only from an approved sheet (409) |
| F | Staff payables: balance, open items, settlements; refusals | Reads 200; empty / unknown requests refused. No money moved |
| G | Messaging + WhatsApp templates | No secret values returned; another company's setup refused |

## Not tested (not approved / not possible)
- Notify (would send real messages), allowance Post / reverse (live accounting), staff advances / payments.
- Approve -> back to draft -> statements: needs a user with "Approve allowances". To do this, give that right to a user (or let the screens session test it).
- Bulk close of a delivered booking: all test bookings are in 2027, and future trips cannot be closed.

## Owner questions
1. Should the company admin role have "Approve allowances" and "Post allowances" by default?
2. Bulk tools answer HTTP 200 with "Conflict / Skipped" rows instead of 4xx. Is that the intended API contract? (Fine for the screen; integrations must read the rows.)
