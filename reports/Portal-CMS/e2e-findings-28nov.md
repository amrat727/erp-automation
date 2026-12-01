# Portal CMS end to end - findings (28 Nov 2026)

Test: `tests/portal-cms/portal-cms-e2e.spec.ts` (12 steps, real QA records "QA Auto <kind> <STAMP>", all deleted at the end).
Run: `$env:RUN_STAMP="CMS28X"; npx playwright test --project=portal-cms tests/portal-cms/portal-cms-e2e.spec.ts --workers=1` (`$env:ONLY="11,12"` runs only those steps).

## Bugs found (raised in Jira 28 Nov 2026: KAN-200 = BUG-182, KAN-201 = BUG-183, KAN-202 = BUG-184, KAN-203 = BUG-185; no screenshots attached yet)
| # | Where | What | Evidence |
|---|---|---|---|
| 1 | CMS > Sponsored Offers | Header chip says "4 live" but the Live tab says 3 (the ended offer is counted as live). Same wrong figure in Overview > Content areas "Sponsored Offers 4 live". | E2E-CMS-08 (3 runs) |
| 2 | CMS > Deal Cards | Header chip says "10 live" but only 9 cards are Live (one Ended). Same in Overview > Content areas "Deal Cards 10 live". Overview top tile "Deal cards live 9" is right, so the Overview contradicts itself. | E2E-CMS-08 |
| 3 | CMS > Sponsored Offers | A photo uploaded in the form (upload returns 200 and the Image field is filled) shows "No photo available" on the offer card in the list. | E2E-CMS-01 |
| 4 | CMS vs B2B | Deal cards can be created for Visa and Self Drive (and are live: "UAE visa in 24 hours", "Dubai SUV week") but the B2B portal has no Visa or Self Drive search screen, so those cards can never be seen. | E2E-CMS-12 |

## To confirm with the product owner (behaviour unclear, not raised as bugs)
- The CMS says live offers "take turns" on the B2B home. In 41 reloads over about 4 minutes the home always showed the same offer (#1, Jumeirah). A new offer for Flights showed only under the Flights search, never on the home.
- Overview "Screens customised 4 of 5" - the CMS has 11 screens; what do 4 and 5 count?
- Sponsored offer #1 in the list is "Priority 2" in the portal data, the ended Emirates offer is "Priority 1". Is the order meant to follow priority?

## Works as the CMS promises
- Draft is never shown on B2B; Publish shows on B2B in 36-55 s; Delete removes from B2B in 36-49 s ("within a minute").
- Deal card: Home page switch and Search screen switch each decide their own place on B2B; tab counts follow.
- Overview "What agents see now" equals the real B2B home (same offer, same four cards, same order); ended offer and ended card are not shown.
- CMS Checkout Fields for Hotel (8) and Lead contact (12, 2 hidden) equal what the B2B hotel checkout asks.
- Document "Add Document" preview works.

## Not testable / not covered yet
- Login Slider: photos show only on a company portal domain; Sandbox has none (Company > Portal > Domains: None) so the shared B2B sign-in page can never show them. Needs a domain on the test company.
- Storefront (B2C not set up), Email Templates, Documents "Customise", Listing Layout and Package Options effects on B2B, per-agent audience ("Shown to"), Scheduled and Ended date rules: not exercised end to end. Writing to Listing Layout, Package Options, Checkout, Documents and Emails would change content that is already live, which was outside "QA records only".
