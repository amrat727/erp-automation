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

## Retest of open PAPI bugs (14 Dec)

- **Fixed, moved to Done (18):** PAPI-23, 130, 138, 139, 142, 143, 144, 146, 147, 148, 149, 150, 151, 153, 154, 155, 156, 159. Each has a retest comment.
- **Still failing (open):** PAPI-42 (supplier with no default currency saved), PAPI-158 (99 adults priced).
- **Not retestable on DMC:**
  - PAPI-129: needs a year-end call (not allowed).
  - PAPI-132, PAPI-133: flight search is down (503).
  - PAPI-141: would sign in to the mailbox.
  - PAPI-152: DMC has no closed year.
  - PAPI-160: no hotel supplier of our own.
- PAPI-167: not a bug (the test had used the Sandbox cancel id). A comment was added.

## booking-edit UI journey on DMC

All 14 steps pass. It uses agent "Arabian Gulf Holidays LLC", Rove Downtown (Rover Room), the Evening Desert Safari and the DXB → The Dubai Mall private sedan transfer.

- Product bugs seen are all already open: KAN-210, KAN-220 (a hotel's dates can't be changed; re-pricing falls back to the Single room), KAN-221.
- Rule questions:
  - A back-dated manual line is accepted.
  - A line outside the stay is accepted.
- Test bookings were cancelled.

## Bulk / volume files

core-edge-writes, core-volume and supplier-volume are **off on DMC** (`ALLOW_BULK_RECORDS=1` to run). Each would leave 20–200 permanent test-named records. Their checks are covered by core-validation with realistic records.

## Full run on DMC (14 Dec)

47 files: **5,960 passed, 10 failed**, the rest skipped (plan limits, endpoints removed, bulk files off). api-auth was not run (wrong-password logins could lock the account).

- **8 failures are known open bugs:**
  - PAPI-165: journal dated 9999 gives 500.
  - PAPI-164: company name over 150 characters saved.
  - PAPI-158, twice: 99 adults priced.
  - PAPI-166: Pilot Support appears in chat contacts.
  - PAPI-42: no default currency.
  - PAPI-163, twice: jpg/jpeg upload gives 500.
- **2 were test problems, fixed and re-run green:**
  - Resource mapping: last run's mapping is switched back on.
  - Resource type in use: correctly refused (RESOURCETYPE_IN_USE).
- **Clean-up:** test reservation 493 (Blue Lagoon) was left Pending and is now cancelled. No other test bookings are open.

## Real end-to-end booking journeys (14 Dec, afternoon)

The suite is `tests/api/journeys/booking-journeys.spec.ts`; it runs with `ALLOW_DMC_WRITES=1`. 12 journeys, 65 checks (J12 stop sale added 14 Dec night).

- Own test hotel **Bastakiya Courtyard Hotel** (supplier 547): Approved, rooms Courtyard Room / Heritage Suite, contract 217, allotment 50, Early Bird promotion 51. Supplier money is posted only on this hotel.
- Agents: Arabian Gulf Holidays LLC (AED, credit AED 10,000) and Horizon Global Travels Pvt Ltd (USD, new).

| Journey | Result |
|---|---|
| J1 book → confirm → invoice → receipt → hotel paid → PDFs → free cancel → automatic credit note → refunds; every journal balanced | ✅ works (bugs PAPI-169/170/171 seen on the way) |
| J2 cancellation charges at 40 / 18 / 10 / 5 days | ❌ PAPI-170: no charge worked out from the policy. A typed-in charge is billed correctly. |
| J3 pricing: seasons, occupancy, suite, meals, extra bed, minimum stay, Early Bird, season split, out of contract | ✅ correct. ❌ PAPI-172: a child sharing the parents' room cannot be booked. |
| J4 allotment of 4 rooms | ❌ PAPI-169: never used; a 5th room is sold |
| J5 amendments (nights, meal plan; dates refused once Confirmed) | ✅ |
| J6 group of 3 rooms on half board | ✅ |
| J7 money limits (overpayment, over-refund, overpaying the supplier, wrong currency) | ✅ all refused |
| J8 quote → accepted → reservation (POST /reservations with quoteId) | ✅ |
| J9 hotel + transfer + safari trip, one invoice, cancel only the safari → credit note for the safari | ✅. ❌ PAPI-170 also on activities (comment added). |
| J10 invoice above the agent credit limit | ❌ PAPI-173: accepted; available credit shows 0, not -206 |
| J11 USD agent: AED price converted at 0.27229, USD receipt to the USD bank (base 36.73) | ✅ |
| J12 stop sale (14 Dec, night): Courtyard Room closed 6-7 Apr 2027 on our own hotel | ✅ closed nights refused ("Stop sale on 2027-04-06"), also stays that only partly touch them; 4-6 and 8-10 Apr still sold; the Suite still sold; a booking made before the stop sale stays Confirmed; lifting it opens the dates again. ❌ PAPI-175: an "On request" night is sold as a normal Pending line, with no on-request flag |

**Questions for the owner:**
1. Agent markup is 0, so sell = cost.
2. Should Early Bird cover meal supplements?
3. Should a Pending line hold the allotment?
4. Child ages are not in the contracted pax.

**Clean-up:** every journey booking is cancelled, nothing is due, and both agent credits are back to start.
