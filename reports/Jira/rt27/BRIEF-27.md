# Retest brief, 27 Dec 2026 (helpers read this first)

Read `reports/Jira/rt26/BRIEF.md` first: where things are, the probe helpers, logins, verdicts and the output format are the SAME. Only the differences are listed here.

## Differences from 26 Dec
- Ticket list with descriptions and the last 4 comments: `reports/Jira/rt27/ready-27dec.json`. Read the full text and all comments of your tickets with `MAX=8000 node scripts/jira/describe.mjs KEY` and `node scripts/jira/comments.mjs KEY` (read only). Most were retested on 26 Dec: start from the last retest comment, check the points it said were still wrong, AND re-check the points it said were fixed (a fix can break again).
- Scripts in `scratch/rt27-<GROUP>/`, screenshots in `reports/Jira/rt27/shots/` named `KEY-n.png` (local only, never commit). Result file: `reports/Jira/rt27/result-<GROUP>.json`, same format as 26 Dec, comment text starts "Retest 27 Dec 2026 on DMC, real user: ...".
- DMC is a TEST environment since 27 Dec (owner): you may create, change, cancel or deactivate records freely, including existing ones, if a check needs it. Still: realistic names only (no "test"/"QA Auto" junk), restore any setting you change (company payment settings, contracts, packages) to how you found it, and list every record you touched in `dataTouched`. Bookings for validation are allowed. Never send real e-mails to outside people. Accounting: no year-end / period close / revaluation.
- Nothing in Pilot should be DELETED; any Delete action is itself a bug (deactivate only).
- If the login session has expired, run `npx playwright test --project=setup` in the matching repo (once; tell me if it fails).
- The server is slow and shared with 1 other helper: one browser at a time, generous timeouts, close the browser when done.
- Do NOT write to Jira, do NOT use the Atlassian connector, do NOT git commit / stash / reset.
- Owner decisions already given: flights are NOT to be tested (PB2B-25 = notcheckable, note it); multi-day chauffeur hire MUST be bookable (PB2B-45); the promotion stacking question (which mode gives 10% + 5% = 15% off) is still open with the owner.
- Every bug counts: a new, different problem goes in `newBugs`. Check first whether it is already raised (search Jira read-only: `node scripts/jira/search.mjs "<words>"` if it fits, or GET /rest/api/3/search/jql) and give the existing key if so.
