# API validation on DMC - night of 14 Dec 2026

All modules, one file at a time, with ALLOW_DMC_WRITES=1, realistic data, and the owner's OK for all modules including Accounts.

## Results

| Module | Files | Passed | Failed | Notes |
|---|---|---|---|---|
| Core validation (15 master screens) | 1 | 720 | 0 | 1 bug: PAPI-161 |
| Core / System | 11 | 393 | 14 | see below |
| Supplier | 6 | 311 | 9 | PAPI-163 new, PAPI-42 still open |
| Agent | 3 | 186 | 6 | mostly plan limits (403) and setup |
| Contracts | 2 | 116 | 1 | 1 local trace-file glitch (re-run, after the supplier fix) |
| Commercial / Products | 2 | 175 | 13 | plan limits, flight search 503, PAPI-158 |
| Reservations / CRM | 3 | 273 | 7 | status 11 not active on DMC |
| Accounts | 2 | 375 | 1 | after the fix (re-run 14 Dec morning): 107/109 flows + 268 masters; PAPI-165 |

## New bugs raised in Jira
- **PAPI-161** View Types and Room Categories save an EMPTY name (records 48 / 298, now inactive)
- **PAPI-162** Countries save a country that is not in the reference list (XAT Atlantis id 287, now inactive) - regression
- **PAPI-163** Supplier image upload: .jpg / .jpeg answers 500
- **PAPI-164** Company edit saves a company name over 150 characters
- **PAPI-165** Manual journal dated 9999-12-31 answers 500
- Comments "still failing on DMC": PAPI-42 (supplier default currency), PAPI-158 (99 adults priced)

## Incident: DMC e-mail sending settings were reset
The platform test still listed company id **3** as "another company" (that was right on Sandbox, but DMC IS company 3).
It sent `PUT` (a fake smtp.example.invalid account) and then `DELETE` to `/core/companies/3/email-sending`. Both succeeded.
DMC's e-mail sending account is now **empty** (`account: null`). We have no record of whether an account was set before.
- If DMC had a mailbox connected (Company > E-mail sending), it has to be connected again by the owner (it needs the mailbox password).
- Fixed in the test: real company ids are only READ now; PUT / DELETE go only to ids that cannot exist.

## Not bugs (test or setup)
- Plan limits: "Your plan doesn't include Unified travel wallet / Agent tiers / Discount offers" (403) - DMC plan, not a bug.
- No payment gateway tagged on DMC, Pilot.Business not answering (schedules, feedback form), flight search 503.
- Cloudinary URLs instead of /uploads/... - the tests expect the old storage.
- Supplier capitals / 6 identical creates saved - allowed by the owner's rule (16 Nov: same supplier name is allowed).
- 151-character master names "saved" - the test name ended in a space, the server trimmed it to 150. Test fixed.
- Status 11 (Quoted) is not active on DMC; countries use 2-letter codes (AE).

## Questions for the owner
- "Pilot Support" (user 1) appears in DMC's chat contacts - intended?
- A service can be added to a Cancelled reservation (HTTP 200) - allowed?
- Contracted price with 99 adults still answers 200 (PAPI-158).

## Data left on DMC (realistic, inactive unless noted)
- Shared own records: agent Blue Lagoon Travels Pvt Ltd (Approved), supplier Sahara Nights Desert Camp LLC (On hold), supplier Al Khayma Desert Camp LLC (Blocked by the supplier test - can't go back to On hold), agent Gulf Horizon Tours LLC (Approved).
- Core screens: 3 realistic records each (e.g. Private Beach, Kids Club, Prayer Room, Creek View, Signature, Dubai Frame), active.
- Test suppliers and agents created by the runs: Blocked + inactive. Contracts: Draft + inactive. Reservations: Cancelled.
- Accounts: every receipt posted (Gulf Horizon Tours, 000526-000528) is reversed (JV-2026-00048..00055).

## Accounts re-run (14 Dec morning)
- Cause of the skips: GET /accounts/chartofaccounts returns only the first page by default; DMC has 59 accounts. The test now asks for all of them (income 4900, cost 5100, payable 2100).
- **Second issue, fixed:** the POST answer is now { journal: { header, lines } }, so the first re-run could not read the new ids and left **15 test journals of 1 AED unreversed** (JV-2026-00056..00068, JV-2027-00001/00002). All 15 were reversed by hand the same morning (JV-2026-00071..00083, JV-2027-00003/00004). The test now unwraps the answer, and its cleanup reverses any of OUR open journals created after the run started.
- Final re-run: 107 passed, 1 real bug (PAPI-165), and **no open test journal left** (checked after the run).

## Test clean-up (14 Dec, later)

- **49 leftover test reservations** of the test agent "Gulf Horizon Tours LLC" were cancelled (lines first, then the reservation, DMC status 59). None are left Pending. The tests had been cancelling with Sandbox status id 2, which does not exist on DMC.
- Tests now use DMC status ids (`DMC.status` in dmc-data.ts): Pending 54 … Accepted 62.
- **PAPI-167 is not a bug.** A cancelled reservation refuses new services (400). The ticket has a comment saying it can be closed.
- Other test-only fixes:
  - Master names no longer clash with real DMC records.
  - Countries accept 2-letter codes.
  - Cloudinary upload URLs are accepted.
  - Same supplier name is allowed (owner's rule).
  - Plan-limited features (wallet, tiers, discount offers, disruptions), the missing pricing-rules endpoint, the flight 503 and Pilot.Business being down are skipped with a reason.
  - Past service date: the price check refuses it (400).
- Re-run of the 14 changed files: all clean except the real bugs **PAPI-158** (99 adults priced) and **PAPI-163** (jpg/jpeg upload 500).
