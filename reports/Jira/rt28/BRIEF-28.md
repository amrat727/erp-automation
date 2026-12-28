# Retest brief, 28 Dec 2026 (helpers read this first)

Read `reports/Jira/rt26/BRIEF.md` first: where things are, the probe helpers, the verdicts and the output format are the SAME. Only the differences are listed here.

## Differences from 26 Dec
- Your tickets: `reports/Jira/rt28/input-<GROUP>.json`. Sahil moved all 85 to "Ready for Testing" on 28 Dec 2026 between 13:55 and 13:58. Read the FULL text and ALL comments of each ticket first (read only): `MAX=8000 node --env-file=.env scripts/jira/describe.mjs KEY` and `node --env-file=.env scripts/jira/comments.mjs KEY` (from the erp-automation folder; if a script needs dotenv and it is missing, use `--env-file=.env`). Many tickets carry an "Owner decision (27 Dec 2026)" comment: that decision is the expected result, test against it.
- Tickets that were retested before (Reopened ones): start from the last retest comment, check the points it said were still wrong, AND re-check the points it said were fixed (a fix can break again).
- Scripts in `scratch/rt28-<GROUP>/`, screenshots in `reports/Jira/rt28/shots/` named `KEY-n.png` (local only, never commit). Result file: `reports/Jira/rt28/result-<GROUP>.json`, same format as 26 Dec; comment text starts "Retest 28 Dec 2026 on DMC, real user: ...".
- Logins were refreshed 28 Dec just before you started (ERP `playwright/.auth/session.json`, B2B `../b2b-automation/playwright/.auth/b2b.json`). If one expires, run `npx playwright test --project=setup` in that repo once; tell me if it fails.
- DMC is a TEST environment (owner, 27 Dec): you may create, change, cancel or deactivate records freely, including existing ones, when a check needs it. Still: realistic names only (no "test"/"QA Auto" junk), restore any setting you change (company payment settings, contracts, packages, agent access) to how you found it, and list every record you touched in `dataTouched`. Bookings for validation are allowed. Never send real e-mails to outside people. Accounting: no year-end / period close / revaluation.
- Nothing in Pilot should be DELETED: any Delete action is itself a bug (deactivate only). Never delete records yourself.
- Audit History: the owner wants it on every screen, capturing every change in readable words (names, not ids). When a ticket is about a change, also look at the Audit History of that record.
- Six helpers (A-F) share the slow server: one browser at a time from you, generous timeouts (pages can take 10-20 s), close the browser when done.
- PRICE RULES: group B creates temporary price rules. Group B: scope every rule you create to ONE agent (prefer a dedicated agent such as Horizon Global, not Sahil Chauhan 761 or the QA agent that groups C/F book with), and switch every rule you made to inactive when done. Other groups: if a price looks off, check Finance/Price Rules for an active rule before calling it a bug.
- Do NOT write to Jira, do NOT use the Atlassian connector, do NOT git commit / stash / reset (other sessions share this checkout).
- Owner decisions already given: flights are NOT to be tested; multi-day chauffeur hire MUST be bookable; margin comes from price rules only; one size standard in the whole system (no exceptions); Cabin Crew AI `PUT /ai/history` is by design.
- Every bug counts: a new, different problem goes in `newBugs`. Check first whether it is already raised (read-only Jira search: `node --env-file=.env scripts/jira/search.mjs "<words>"`, or POST /rest/api/3/search/jql) and give the existing key in the bug if so.
- Necessary fields that are missing go in `missingFields`, not in `newBugs`.
- Write the result file as you go. Cover EVERY ticket in your input. Final reply: counts per verdict, the `back` keys with one line each, new bug titles, data touched.
