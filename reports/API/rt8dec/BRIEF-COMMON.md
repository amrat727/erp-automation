# Common brief for the 8 Dec "not covered yet" API agents

Repo: C:\Users\Test Account\Documents\erp-automation (Playwright, project `api`, no browser).
- Fixtures: tests/api/api-fixtures.ts (`api` = company admin of Sandbox company "sb", `anon` = no token, helpers `rows()`), tests/api/api-helpers.ts, agent-helpers.ts, supplier-helpers.ts, contract-helpers.ts. Read 2-3 existing specs first (api-reservation-writes.spec.ts, api-accounts.spec.ts, api-remaining.spec.ts) and copy their style: test.describe per area, clear titles, "refused"/"never 500" checks, cleanup lists.
- API definition of the LIVE build: reports/API/swagger-8dec.json (use it for paths, bodies, enums). Base URL comes from env.ts API_BASE.
- Credentials only from .env through the fixtures. Never print or write tokens/passwords.
- Run ONLY your own spec, always: `npx playwright test --project=api --workers=1 --output=test-results-<area> --reporter=json <spec>` with env PLAYWRIGHT_JSON_OUTPUT_NAME=reports/API/rt8dec/<area>.json (stdout to reports/API/rt8dec/<area>.log). Never run other specs or the whole suite. Use --grep to iterate on parts.
- Levels: basic (lists, shape, read-back, no-token 401), business rules, negative input (missing/unknown/empty/huge/negative/wrong type/enum 99/dates reversed/1MB body/odd paging), unknown ids (404 not 200/500), cross-company id (403/404), concurrency where cheap, idempotency.
- A test that documents a product bug must FAIL (bug evidence) and sit OUTSIDE test.describe.serial chains.
- Separate test mistakes from product bugs: when a test fails, check the body against swagger-8dec.json and the error text before calling it a bug. Rule-dependent behaviour = QUESTION, not bug.

## SAFETY (hard rules)
- Create only records named "QA Auto API ..." and clean them up (deactivate / cancel / void / delete) in afterAll even on failure. Never edit or delete real data.
- Accounting IS set up on Sandbox (postings are real). Never call year-end, period close/reopen, revaluation POST, PUT /accounts/settings. A valid journal must be reversed in the same test.
- Never deactivate the own company; never approve a QA supplier; never PUT loyalty.
- No real e-mail / SMS: do not call any send/email/retry/test-email/forgot-password/reset-password endpoint with a valid target; only with unknown ids or invalid bodies (expect refusal). Do not send portal credentials.
- No real external bookings: flight/hotel/transfer/activity BOOK, hold, ticket, allotment-hold calls only with invalid input (expect refusal). Search calls are allowed but keep them few (<= 10 per product, small date ranges, future dates).
- Do not PUT/DELETE system configuration, data-retention policies, company email-sending settings, environment settings; read + invalid input only (and verify nothing changed).
- AI / Intelligence calls cost money: max 6 valid AI calls in total; the rest invalid input.
- Wrong-password logins hit the real user (lockout risk): none.
- Keep the run small: no volume tests above 20 records.

## REPORT (your final answer, nothing else)
1. Spec file(s) written and final pass/fail counts.
2. FINDINGS list, each: title; endpoint + method; exact request body; actual status + response excerpt; expected and WHY (swagger / rule / consistency); severity guess; test title that shows it. Mark each as BUG or QUESTION.
3. Anything you created that is still not cleaned up.
4. Anything you skipped for safety.
