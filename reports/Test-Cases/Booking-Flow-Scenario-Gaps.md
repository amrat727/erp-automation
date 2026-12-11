# Booking flow (ERP → B2B): scenario gaps

_10 Dec 2026. Based on the test titles in these specs:_
`tests/e2e/booking-flow`, `tests/e2e/booking-edit`, `tests/reservation/*`, `tests/quotes/*`,
`tests/api/api-reservation-*`, `b2b-automation/tests/booking/*`, `b2b-automation/tests/search/*`.

## 1. What is already covered

| Area | Covered by | What it checks |
|---|---|---|
| ERP booking, start to end | booking-flow TC-E2E-01..11 | new agent, access, product search, hotel booked, money (sell/cost/margin), invoice, part receipt, part supplier payment, documents, **free** cancel, credit note, refunds, audit, allotment returned |
| ERP itinerary edit | booking-edit EDIT-00..12 | add hotel / activity / transfer, remove a line, change hotel dates, back dates, extreme inputs, re-price, a confirmed line is locked |
| B2B hotel booking | hotel-booking TC-BOOK-01..11 | book on credit line, credit goes down, **free** cancel, credit back, invoice and voucher |
| B2B amendment | amendment TC-AMD-01..09 | one extra night (instant change), special request, withdraw, free cancel |
| B2B search | search TC-SRCH-01..08 | one hotel price incl. early bird, activities / transfers / flights return results, required fields |
| Reservation API | api-reservation-* | status walk, traveller rules, transactions, overpayment, quote versions, 404 / 401 / never 500 |
| Reservation / Quote screens | reservation-ui, quotes-ui | lists, filters, forms, tabs, totals on **existing** records (read only) |

**Pattern:** the "happy path" (one hotel, AED, credit line, free cancel) is tested well.
Almost everything else is either not tested or was checked only **manually** on 10 Dec
(B2B deep validation, bookings 000466 / 000468 / 000469). Manual checks do not repeat,
so those are listed as gaps too.

## 2. Gaps, most risky first

### P1: money can go wrong

| # | Missing scenario | Why it matters |
|---|---|---|
| G1 | **Cancel inside a penalty window** (25 % / 100 % band): charge, partial credit note, supplier cost, agent credit | Every test cancels for free. The real money case is not tested in ERP or B2B. |
| G2 | **Non-refundable rate**: book, then cancel → full charge, nothing refunded | Not tested at all |
| G3 | **B2B booking checked in the ERP**: same reservation, agent, guests, sell / cost, supplier, cancellation table, invoice | B2B tests check only the B2B screens |
| G4 | **Agent markup** (%, fixed, per service type, different per agent) → B2B sell price | Checked manually only (10 Dec) |
| G5 | **Child pricing by product age bands** (infant 0–2 on one hotel, 0–4 on another), extra bed, child supplement + family rate | Checked manually only |
| G6 | **Contract priority**: two contracts on the same dates → the higher number wins | Checked manually only |
| G7 | **Credit limit edges**: price above available credit is refused; price exactly equal is allowed | Not tested |
| G8 | **Amendment with money**: shorter stay (refund the difference), date shift, change with a penalty, team request quoted → agent accepts → pays | Only "one night longer" and "withdraw" are tested |

### P2: booking can go to the wrong state

| # | Missing scenario | Why it matters |
|---|---|---|
| G9 | **Allotment**: stop sale hides the room; release period; "on request" booking → On Request → ERP confirms or rejects | Only "rooms go back after cancel" is tested |
| G10 | **Last room**: two agents book the last room at the same time; double click on Book → one booking only | Duplicate bookings / overbooking |
| G11 | **Price changed between search and book** (contract edited, promotion ended) → agent sees the new price before paying | Not tested |
| G12 | **Promotions**: stay-pay (4 = 3), min-stay, combinable vs not combinable | Only early bird is tested |
| G13 | **Activity and transfer booked from B2B** (and cancelled) | Done manually (000468 / 000469), not automated |
| G14 | **Cart with several services** (hotel + activity + transfer) in one booking; multi-room booking | Not tested |
| G15 | **Quote → booking**: create a quote, publish, agent accepts, convert to a reservation; B2B "Add to quote" | Only reads of an existing quote |

### P3: rules, roles and edges

| # | Missing scenario | Why it matters |
|---|---|---|
| G16 | **Occupancy**: 5–6 adult room shows in B2B; too many people → "no result found"; guests 2+ count toward capacity | Owner rules (10 Dec), manual only |
| G17 | **Dates**: same-day check-in, year boundary (31 Dec – 3 Jan), weekday vs weekend rate, long stay (30 nights) | Not tested |
| G18 | **Another currency** (USD agent), exchange rate applied, VAT from company details | booking-flow can do it only with BOOK_CUR set; normally skipped |
| G19 | **B2B users with fewer rights** (search only, no book); Blocked / On hold agent trying to book in B2B | Only checked through the ERP API |
| G20 | **Checkout negatives**: missing guest names, guest ages not matching the search, terms not accepted | Not tested |
| G21 | **Status flow in the UI**: On Request → Confirmed → Vouchered, supplier confirmation number entered | API walk only |
| G22 | **E-mails**: confirmation / cancellation e-mail content (guest, dates, price), without sending to real people | Only the time zone of "Emails sent" is checked |
| G23 | **Agent must not see** supplier e-mail / phone; supplier and contract check-in/out times match | Owner rules (10 Dec), manual only |

## 3. Also worth knowing

- Several B2B tests expect fixed amounts (for example AED 2,203.20). If the contract
  changes, they fail even when the app is right. Better: work out the expected price
  from the ERP contract in the test.
- Sandbox was deleted on 9 Dec. Tests built on Sandbox data must be re-checked on DMC
  before new scenarios are added on top of them.
- On DMC only realistic data may be created, and every booking must be approved first.

## 4. Status

| Gap | Status (10 Dec 2026) |
|---|---|
| G1 + G3 | **Passed** (10 Dec): `b2b-automation/tests/booking/penalty-and-erp.spec.ts` PEN-01..11. Booking #000471 (Omar Petrov, Rove Downtown 18-19 Dec, AED 441) cancelled 8 days before arrival → charge AED 220.50 (50 % band) in B2B and as an ERP "Cancellation charge" line; allotment back. First run timed out after booking (test bug, fixed); finished with `B2B_PEN_RESUME`, so only one booking and one charge. |
| G2 | **Passed** (10 Dec, 3rd try; the first two stopped at checkout before paying = test bugs, no charge): booking #000473 (Vikram Farouk, Heritage Classic Room 8–9 Feb 2027) sold at **AED 460** (cost 420 + a markup someone had set by then), cancelled → charge 460, refund 0, ERP "Cancellation charge" line 460, allotment back. Bug **KAN-247** (BUG-364): the charge line's cost is 460 = sell; the hotel's charge should be 420. |
| G5 + G6 | **Automated, read only** (10 Dec): `b2b-automation/tests/search/pricing-rules.spec.ts`, 15 tests, all pass with known bugs marked. Expected prices are worked out from the live ERP contract and the room's age bands. G6: Deluxe / Suite priced from priority 1 instead of 2 (KAN-238, marked); the Classic Room only in priority 3 is priced right. G5: ages 3 / 4 / 12 / 13 (Creekside) and 2 / 11 / 12 (Rove) right; a baby under 2 is counted as a third guest (Rove 1,653.75 instead of 1,323; Creekside 2,094.75 instead of 1,575) - PB2B-41 / KAN-242, marked. Age -1 accepted (PB2B-44, marked). |
| G4 | **Automated** (10 Dec, owner approved changing the markup): `b2b-automation/tests/search/markup.spec.ts`, 4 tests, all pass. Hotel 10 %: Markup page preview 10,000 → 11,000 and Sell = net x 1.10 on all 9 Creekside prices (e.g. 1,260 → 1,386), the agent still pays the net 1,260 at checkout. Fixed AED 100: Sell = net + 100. An activity markup does not touch hotels; a switched-off markup shows no Sell. The markup is put back to what it was after every run (0). Not covered: a second agent / sub-agent (the QA agent has none). |
| G9 | **Automated, read only** (10 Dec): `b2b-automation/tests/search/allotment.spec.ts`, 5 tests, all pass. Nights are picked from the live ERP allotment: a released night (Rove, inside the 7-day release) is not sold; the first night before its release date is sold; stop sale (Creekside Deluxe 21 Feb 2027) hides that room while the Suite stays on sale; the night before is on sale. On-request night (20 Feb) is hidden instead of On Request - KAN-240, marked. Not possible yet: booking an on-request room and the ERP confirming / rejecting it (blocked by KAN-240). |
| G7 | **Run 10 Dec** (`b2b-automation/tests/booking/credit-limit.spec.ts`): CR-01 **pass** - with available credit 1 dirham below the price, Pay from credit line is refused and nothing is taken. CR-02 **pass** - with available credit exactly equal to the price the booking goes through and available becomes 0. CR-03 failed because of a test bug: the room picker booked the non-refundable Heritage Classic Room instead of the Deluxe (res 000476), so cancelling cost a real AED 420. Picker fixed and checked on 3 rooms. Credit limit back to 150,000. |
| G8 | **Run 10 Dec** (`b2b-automation/tests/booking/amendment-money.spec.ts`). A (Creekside, March 2027, 10 % early bird): AMM-01 book 3 nights AED 1,417.50 **pass**; AMM-02 one night shorter -> "You get back AED 472.50", refunded to the credit line at once, ERP line 945 **pass**; AMM-03 same 2 nights a week later -> difference 0, ERP dates follow **pass**; AMM-04 team quote AED 157.50 sent in the ERP, agent pays it (Accept & Pay > Pay From Credit Line), credit down 157.50 - **but the ERP cannot Complete it** (400 "The agent portal isn't answering back-office requests"), so the request stays "Accepted - in progress" and the agent cannot cancel the booking (res 000481 stuck, free cancel until 28 Feb 2027). B (Rove, 8 days ahead, 50 % band): shortening 2 -> 1 night offers **"You get back AED 441.00" - the full removed night, no penalty** (contract: 50 % = 220.50). Not confirmed by the test; the booking (000482) was cancelled instead: charge 441 = 50 %, correct. Also seen: after an instant change the line gets a NEW confirmation number (7HUMYV -> QK98YP), and the booking header says "15 - 24 Mar 2027, 9 nights" for a stay that is now 22 - 24 Mar. Jira: **KAN-248** (Complete fails, booking locked; AMM-04 now skipped by default, B2B_AMM_QUOTE=1 runs it) and **PB2B-54** (full refund inside a penalty band; PEN-AMM-01 marked). The old start date in the header is the same problem as PB2B-53. |
| G10 | **Run 11 Dec** (`b2b-automation/tests/booking/last-room.spec.ts`, B2B_LR_NIGHT=2027-04-21), 5 pass. Creekside Royal Majlis Suite, allotment 2 a night. LR-01 double click on both Pay steps -> ONE booking, allotment 2 -> 1 (**pass**). LR-02 two sessions of the agent pay for the last suite together -> only one confirmed (PH261211-9ZVY7F), allotment 0 (**pass**) - but the other session was stopped by "This price has expired - search again", not by a sold-out message, so the true race is only partly proven. In the first try (20 Apr, test fault: the credit button was never pressed) BOTH sessions got "Held with the supplier" on the one suite left: a hold does not take the allotment (balance stayed 1, then 2 after cancel) - **asking the owner** whether a hold should reserve the room. LR-03 no instant suite left (**pass**); LR-04 all bookings cancelled free (charge 0), allotment back to 2 (**pass**). Bookings 000483 (Mateo Rahman) and the 21 Apr ones: all cancelled, AED 0 charged. |
| G11 | **Run 11 Dec** (`b2b-automation/tests/booking/price-change.spec.ts`), 3 pass + 1 expected fail. Checkout opened with the early booking (AED 1,559.25), promotion 43 switched off in the ERP, Pay -> "The price of this room has changed to AED 1,732.50 - review it and check out again"; Pay again -> "Pay AED 1,732.50 from credit line" (the agent is never charged the old price - **correct**). **Bug PB2B-55**: the Payment box and the Pay button keep showing AED 1,559.25 after the message (two prices on one screen). Nothing paid; promotion 43 back on and approved. Also seen: the Deluxe base price is now 1,732.50 (contract 194, priority 2) instead of 1,575 (contract 193) - KAN-238 looks fixed. Re-run of pricing-rules.spec.ts (11 Dec): KAN-238, PB2B-41 and PB2B-44 now pass on B2B - their test.fail marks removed (14/14 pass); the Jira issues are left for the owner to close. |
| G12 | **Automated, read only** (11 Dec): `b2b-automation/tests/search/promotions.spec.ts`, expected price worked out from the live ERP promotions. 5 pass, 2 skip: early booking 10 % alone on 3 nights; early booking + stay-4 5 % together on 4 nights (combinable, each on the original price: 2,100 - 210 - 105 = 1,785); stay across 1 Mar only discounts the March night; April without a promotion = full price. Stay-pay (4 = 3) and a not-combinable pair are skipped: no such promotion exists on DMC yet. |
| G2 data |  DMC data made for it (10 Dec, approved): Creekside Heritage Hotel → room "Heritage Classic Room" (116), contract 196 "Creekside Heritage 2027 Non-refundable Saver" (priority 3, 100 % from booking, 6 Jan–30 Apr 2027), allotment 48 (5 rooms a night). B2B shows it as "Non-refundable", Breakfast AED 420 for 1 night. A run charges the full price to the agent credit. |

## 5. Suggested order

1. G1 + G2 + G3: penalty cancel, non-refundable, B2B → ERP check (one new spec).
2. G4 + G5 + G6: turn the manual 10 Dec price checks into automated tests.
3. G8 + G9 + G13: amendments with money, allotment / on request, activity and transfer.
4. The rest, in P2 → P3 order.
