# Setup combination matrix: result (27 Dec 2026)

**Why:** on the 27 Dec voice call the user pointed out that every module had been tested on its own, never as a whole chain. This run builds that chain on a fresh hotel and crosses the setups:

Supplier → rooms → contract → allotment → agent → add-ons / promotions / price rules → booking on B2B and ERP.

Everything was set up through the ERP screens, and the result checked where a user sees it: the B2B portal, the ERP Product Search, the reservation and the documents.

**Data (DMC, realistic):** hotel **Al Ras Heritage Inn** (supplier 603, DXB-196, Deira) with these records:

| Record | What it is |
|---|---|
| Room 230 | Superior Room |
| Room 231 | Deluxe Creek View Room |
| Contract 236 | All markets, 1 Mar–30 Apr 2027 |
| Contract 237 | May, Indian Subcontinent only |
| Contract 238 | June, GCC only |
| Contract 239 | July, left in Draft on purpose |
| Allotments 52–55 | One per contract |

**How:** the work ran in 6 lanes: the main session plus 5 parallel agents, each with its own stay dates and its own B2B agent. Details for each lane are in the results-*.md files next to this one.

## Totals

| Group | Rows | Pass | Fail | Blocked / skipped | File |
|---|---|---|---|---|---|
| Base (U1, U2, C1–C3, C8, C11, R search) | 10 | 10 (C1–C3 only because the default guest nationality matched; see PB2B-110) | 0 | 0 | results-base.md |
| Markets C1–C13 | 15 | 7 | 8 (one root cause) | – | results-markets.md |
| On request / Blocked R1–R9 | 9 | 6 + 1 partly | 2 (R1 partly, R3) | – | results-onrequest.md |
| Stacked pricing P1–P8 | 8 | 3 (P1 price, P6, P7) | P1 breakdown | P8 skipped | results-pricing.md |
| Markup chain P2–P4 + PR8 (run 27 Dec with 807's own login + sub-agent) | 29 checks | 11 (all prices right; layers stack 100 → 133.10; promotions come off first) | 18 (documents, reservation, accounts, "was" price) | – | results-p2p4.md |
| Sub-agent credit limit S1–S8 (27 Dec, Arabian + sub-agent Testing) | 20 checks | 13 (sub-agent held to its share AND the parent's credit; every booking comes off the parent; invoice + credit note right) | 7 (no upper check, wrong 'Available', checkout mix-up, missing booking numbers, paid invoices block credit) | – | results-subagent-credit.md |
| Promotions PR1–PR10 | 11 | 5 | 4 + 2 owner questions | – | results-promotions.md |
| Add-ons A1–A8 + UI X1–X3 | 11 | 8 | 2 UI | A6 infant part | results-addons-ui.md |

C11 (supplier Blocked) was run in the main session: hidden on B2B and in the ERP Product Search while Blocked, back as soon as it was Approved again. **PASS.**

## What is broken (biggest first)

0. **Sub-agent bookings are booked wrongly in the ERP** (KAN-527, Highest). On 000866 the ERP records sell 242, margin 42 and "due from agent 242", but the agent's credit was charged only 220. The agent's 22 markup to its sub-agent is counted as our revenue. The prices are right everywhere else: our rule, the agent markup and the sub-agent markup each stack on the price before them (200 → 220 → 242 → 266.20). But no document or reservation shows them:
   - The customer invoice ignores the agent's markup (PB2B-112).
   - The reservation doesn't name the markups or the sub-agent (KAN-528).
   - The agent's view says it owes 242 (PB2B-114).
   - The "Your reference" typed at checkout is lost (PB2B-113).
   - The sub-agent's cancel request isn't closed (KAN-529).
   - Small UI items: PB2B-115..118.

1. **Agent markets are ignored** (PB2B-110, KAN-520, High). B2B and the ERP Product Search take the market only from the guest nationality. The Markets / Allotment markets on the agent's Access tab do nothing. So a GCC agent sees India-only contracts, and an agent with no markets sees everything. This is the same root cause as PB2B-70.
2. **On request flow is not safe** (KAN-515 Highest, KAN-519 Highest, PB2B-103/104, KAN-514, PB2B-105):
   - When the hotel declines, the reservation stays On Request and the agent's credit is kept.
   - Cancelling an On request booking gives no credit back.
   - B2B shows no "On request" label before booking, hands out a voucher, and e-mails "Booking confirmed" before the hotel confirms.
   - The agent gets no notice when the hotel confirms or declines.
3. **The reservation doesn't show WHICH rule, markup or promotion applied** (KAN-516 High, KAN-517, KAN-526, KAN-521):
   - The price is right, but the price rule isn't named and the markup is saved as 0.
   - Of two stacked promotions, only one ID is kept, with no type or %.
   - A date change keeps the old promotion ID.
   - Free items from a promotion (transfer, extras) are lost after booking.
4. **Promotion stacking is the wrong way round:** "Non-cumulative" gives 85.50 and "Cumulative" gives 85.00. The B2B "was" price is wrong with promotions plus a price rule (PB2B-108). The tooltip doesn't explain the choice (KAN-518).
4b. **Sub-agent credit** (PB2B-121 High, KAN-530 High, PB2B-122..124):
   - An agent can give a sub-agent a credit limit above its own (7,000 and 50,000 against 6,816.18).
   - Invoices that are already paid (INV-31, INV-33: 1,260) still block the agent's credit.
   - When the parent can't cover a booking, the sub-agent's checkout still shows its own "Available" amount.
   - After a blocked payment, the next checkout opens on the old room.
   - The credit lines show no booking numbers.
   - The limits themselves work: a sub-agent can't go past its share (500 in total), and can't book once the parent has nothing left.
5. **Smaller items:**
   - "Once per stay" extras are shown as "per room" (KAN-522).
   - The credit note has no add-ons (KAN-523).
   - The extras total on B2B is 1 cent off (PB2B-111).
   - Blocking a room mid-search gives the message "price expired" (PB2B-106).
   - Cancelled bookings give a voucher again (PB2B-109, a return of PB2B-28).
   - Markup page while working as an agent (PB2B-107).
   - Two column-width problems at 1366 (KAN-524, KAN-525).

**Fixed and confirmed on retest:** KAN-240 (On request now shown on B2B), KAN-412 (add-ons on the documents), KAN-410 (extras changes audited). Comments were added to those tickets.

## Jira raised in this run (label `setup-matrix`): 39

- **KAN:** 514–526, plus 527, 528, 529 from P2–P4, and 530 from the sub-agent credit run
- **PB2B:** 103–111, plus 112–118 from P2–P4 119–120 from PR8, and 121–124 from the sub-agent credit run
- **Comments on existing tickets:** KAN-240, KAN-393, KAN-410, KAN-412, KAN-516 (twice), PB2B-87, PB2B-88, PB2B-89, PB2B-102, PB2B-114, KAN-528

## Owner questions

1. **Markets:** should the agent's Markets decide the rates, or the guest nationality? (The bugs follow the 18 Dec rule: agent Markets.)
2. May an allotment be linked to a Draft contract? (The screen allows it.)
3. When a hotel declines an On request booking, should the ERP user pick Failed or Cancelled? Should the reservation then close by itself?
4. Should confirming an On request booking use a room from the allotment? (Today it uses none.)
5. Should the agent's credit be charged before the hotel confirms an On request room?
6. **Markup order:** price rule → agent markup → sub-agent markup. Measured 27 Dec: each goes on top of the last (100 → 133.10, i.e. 200 → 266.20). Is that intended, or should each go on the base price (130)?
7. Should a fixed-amount price rule be added per night or per stay? (Today: once per stay.)
8. Should staff "working as" an agent be able to cancel that agent's bookings and set its markups?
9. Which promotion stacking setting should give 10% + 5% = 85 (15% off)?
10. **Stay 3 Pay 2 + 10%:** free night first (180) or both on the full price (170)?
11. Should promotions come off the cost before the price rule is added? (That is what happens today.)
12. Should a room with 0 infants in its occupancy still accept one baby?
13. Is the checkout wording "9 traveller details to fill" (for 2 adults) intended?

## For the user (not Jira)

- **P2–P4: done on 27 Dec**, after the user set up the 807 login ("Arabian") and the sub-agent Testing (amrattest). See results-p2p4.md. Both logins are kept.
- **Booking 000850 (Iyer)** is stuck On Request and holds **USD 40.84** on Blue Lagoon's credit until KAN-515 is fixed. It can't be cancelled anywhere today.
- **Missing fields:**
  - The Change Status dialog has no field for the hotel's confirmation number.
  - The B2B booking page names the add-ons but not their prices.
  - Extras have no supplier cost (already told 23 Dec).

## Clean-up (confirmed through the API)

- **Bookings:** all cancelled and refunded except 000850 (see above). 000849 and 000851 were cancelled without a credit refund (KAN-519).
- **Rooms and agents:** allotment 52 is back to its starting days. Agents 807 and 819 are back to their starting setup. Blue Lagoon (832) and Sahil (761) were never changed.
- **Price rules:** none active. Rule 28 (HTL-AGH-APR10B, P2–P4) and rule 29 (HTL-AGH-EASTER10, PR8) are switched off, not deleted. PR8 booking 000867 cancelled; promotions 68 and 70 back to Draft.
- **P2–P4:**
  - Bookings 000864 and 000866 cancelled and refunded; 807 credit back to 4,183.82.
  - All portal markups cleared; sub-agent credit limit back to 0.
  - AMD-91 left open as evidence for KAN-529.
- **Sub-agent credit:** bookings 000868–000872 cancelled and refunded. INV-2026-00038 is fully credited by CN-2026-00016. 807's limit is back to 10,000 (4,183.82 available), and the sub-agent's limit is back to 0.
- **Promotions:** 65–78 are in Draft.
- **Extras and add-ons:** extras removed from supplier 603. Core add-ons 55–57 kept as master data.
- **Contracts:** 236–238 approved, 239 Draft, and the stray child band removed from 237–239.
- **Kept on purpose** as realistic matrix data: the hotel, rooms, contracts, allotments and promotions (Draft).

## Files

- SCENARIOS.md: the full matrix
- results-*.md: one per group
- records*.json: everything created
- shots/: screenshots, not committed, because they show agent and booking details
- **Scripts:**
  - erp-automation/scripts/setup-matrix/
  - b2b-automation/scratch/mx27/
