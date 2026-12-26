# Retest brief, 26 Dec 2026 (helpers read this first)

Goal: retest Jira tickets that the developer (Sahil) moved to "Ready for Testing", and write one verdict per ticket.

## Where things are
- ERP repo: `C:\Users\dell\Favorites\erp-automation\erp-automation` (run node / npx from here). B2B repo: `C:\Users\dell\Favorites\erp-automation\b2b-automation`.
- Your tickets: `reports/Jira/rt26/input-<GROUP>.json` (summary, epic, first 1500 chars of description, last comment). Read the FULL ticket text + all comments first (read only) with:
  `MAX=8000 node scripts/jira/describe.mjs KAN-123` and `node scripts/jira/comments.mjs KAN-123` (Sahil's fix notes are in the comments; if these scripts does not fit, do a GET on `/rest/api/3/issue/KAN-123?fields=summary,description,comment,attachment` with Basic auth JIRA_EMAIL:JIRA_API_TOKEN from `.env`; site is in `reports/Jira/jira-structure.json`).
- Logins are fresh (26 Dec): ERP session `playwright/.auth/session.json` (company DMC, admin "Amrat"); B2B session `../b2b-automation/playwright/.auth/b2b.json` (QA agent). If a session expires: `npx playwright test --project=setup` in the matching repo.
- ERP UI probe helper: `scripts/lib/probe-lib.mjs` → `open({ allowWrites, log, allow })` gives `{browser, ctx, page}` with baseURL https://erp.nexgenpilot.com; it BLOCKS saves unless `allowWrites: true`. See `scratch/rt18-ui1.mjs` for an example. B2B example: `../b2b-automation/scratch/act-ui.mjs` (dismiss the "Work as Another Agent" dialog with Skip; the setup page may ask "Who are you working for?" → "Continue as Myself").
- API (only to confirm what a screen showed): `scratch/_login.mjs` → `ctx()` gives an authorised request context for https://pilottest.runasp.net.
- Put your scripts in `scratch/rt26-<GROUP>/` and screenshots in `reports/Jira/rt26/shots/` named `KAN-123-1.png`.
- The test server is SLOW and 5 other helpers share it: generous timeouts (pages can take 10-20 s), one browser at a time from you, close it when done.

## Rules (from the owner, all standing)
1. Validate like a real user: open the screen, click what a user clicks, read what they see (messages, PDFs, B2B page). API only to confirm or explain.
2. Company DMC holds REAL data. Never change or delete existing real records. If a ticket needs a write to prove the fix, create a NEW realistic record (real-sounding names, no "QA Auto"/"test" junk), and cancel/restore what you made afterwards; list every record you created or changed in your result file. Making realistic bookings for validation is allowed.
3. Accounting is live: no year-end, period close, revaluation, no posting real journals/payments/invoices unless the ticket cannot be checked otherwise (then prefer to stop at the form and say so). Never send real e-mails to outside people.
4. Do NOT write to Jira (no comments, transitions, new issues) and do NOT use the Atlassian connector. Do NOT git commit, git stash or reset; other sessions share this checkout.
5. Columns or fields that were removed by agreement are not bugs. A necessary field that is missing goes in `missingFields`, not as a bug.
6. A new, different bug you meet goes in `newBugs` (one per problem, with steps, expected vs actual, screen, screenshot). Do not raise it. Every bug counts, also small ones.

## Verdicts
- `fixed`: every point in the ticket now works as expected (say what you checked, which record, what you saw).
- `back`: still broken or only partly fixed (say exactly what still fails, with record ids / screen / message).
- `comment`: fix is there but needs an owner decision, or the developer's comment says it is by design / waiting.
- `notcheckable`: cannot be checked now (say why and what is needed).

## Output: `reports/Jira/rt26/result-<GROUP>.json`
```json
{ "group": "A",
  "results": [ { "key": "KAN-123", "result": "fixed|back|comment|notcheckable",
                 "comment": "Retest 26 Dec 2026 on DMC, real user: PASS/FAIL ... (plain words, what you opened, which record, what you saw)",
                 "shots": ["reports/Jira/rt26/shots/KAN-123-1.png"] } ],
  "newBugs": [ { "project": "KAN|PB2B", "title": "short title", "screen": "...", "steps": "...", "expected": "...", "actual": "...", "shots": [] } ],
  "missingFields": [ "screen: field - why a user needs it" ],
  "dataTouched": [ "what you created/changed and its final state" ] }
```
Write the file as you go (after every few tickets), so nothing is lost if you stop. Cover EVERY ticket in your input file. Final reply: counts per verdict + the `back` keys with one line each + new bug titles.
