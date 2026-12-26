# Setup combination matrix (started 27 Dec 2026)

**Goal:** check how setup on one module meets the next steps of the chain, end to end, the way a real user would. Failures become Jira bugs.

**Setup chain:** Core config → Supplier → Services (rooms) → Contract → Allotment → Agent (B2B access + markets) → booking on B2B and on ERP.

**Data:** a new, realistic supplier on DMC with 2 rooms, plus one agent whose markets get changed for each row (put back afterwards). No QA junk, and no existing records get touched.

**What every row checks:** B2B search (does the hotel show, which rooms, price, "On request" or bookable), ERP booking for the same agent, and the back-office search with agentId.

## The user's scenarios

| # | Contract market | Allotment | Agent market | Expected B2B result | Status |
|---|---|---|---|---|---|
| U1 | All markets | All markets | Asian only | Shows: "all markets" includes Asian | to run |
| U2 | Agent's market | **None** | Same market | To confirm with the owner: hidden, or on request? | to run |

## Combinations built from these

| # | Contract market | Allotment market | Agent rate market / allotment market | Expected (to confirm) |
|---|---|---|---|---|
| C1 | Asian | Asian | Asian / Asian | Shows and can be booked |
| C2 | Asian | Asian | GCC / GCC | Hidden |
| C3 | All | Asian | GCC / GCC | Contract fits, allotment doesn't, so hidden or on request |
| C4 | Asian | All | GCC / GCC | Hidden (contract market doesn't fit) |
| C5 | All | All | Asian / **none** | Hidden (no allotment market, PB2B-70 rule) |
| C6 | All | All | **none** / Asian | Hidden (no rate market) |
| C7 | Asian, room A only in allotment | Asian | Asian / Asian | Room A bookable, room B hidden or on request |
| C8 | Asian | Asian, sold out (0 left) | Asian / Asian | Hidden, or "On request" if allow-on-request is set |
| C9 | Asian | Asian, dates block-out | Asian / Asian | Hidden on blocked dates only |
| C10 | Asian, contract not approved | Asian | Asian / Asian | Hidden |
| C11 | Asian, supplier Blocked or inactive | Asian | Asian / Asian | Hidden |
| C12 | Agent has B2B access off | — | — | Can't log in, or search refused |
| C13 | Market changed on the agent while logged in | — | — | New market applies on the next search |

Rows C1-C13 are my first draft. More scenarios from the user will be added below.

## More scenarios from the user

### Supplier add-ons (Configuration tab > Extras), on top of a correct chain (rooms + contract + allotment + agent)

| # | Add-on setup | Expected on B2B | Also check |
|---|---|---|---|
| A1 | One **mandatory** add-on | Shown on the room, already in the price, can't be removed | ERP reservation line, voucher, invoice |
| A2 | One **optional** add-on | Offered at booking, price added only when picked | Same |
| A3 | Mandatory + optional together | Both shown, each behaving as A1 / A2 | Total = room + mandatory + chosen optional |
| A4 | Add-on with sale dates outside the stay | Not shown | — |
| A5 | Add-on for one room only | Shown on that room only | — |
| A6 | Add-on price per adult / child / infant | Priced by the product's age bands | — |
| A7 | Add-on changed from optional to mandatory after a search | New rule on the next search | — |
| A8 | Booking with add-ons cancelled or changed | Add-on refunded / charged by the policy | ERP cancellation lines |

Earlier partial check: 23 Dec on Bastakiya (KAN-412 add-ons on no document). It was never run on a fresh supplier through the full chain.

### Allotment status: On request and Blocked (full flow, not just search)

| # | Allotment setup | Expected on B2B | Then |
|---|---|---|---|
| R1 | Room on **On request** for the stay | Room shows as "On request", can be booked | Book it: B2B booking status On request (not Confirmed), ERP reservation On request, no allotment used |
| R2 | R1 booking, supplier **confirms** in ERP | Status turns Confirmed on ERP and B2B | Voucher only after confirm; agent sees the change; audit history |
| R3 | R1 booking, supplier **declines** | Status Rejected/Cancelled, credit given back in full | Agent sees the reason |
| R4 | On request on one night of a 3-night stay | Whole stay offered as On request | Same as R1 |
| R5 | Room **Blocked** for the stay | Room not shown; the hotel's other rooms still shown | ERP booking for the same room also refused |
| R6 | Blocked on one night of a 3-night stay | Room not shown for that stay; shown for stays outside it | — |
| R7 | Room blocked after an agent searched (search still open) | Booking refused with a clear message | — |
| R8 | Room blocked after a booking exists | Existing booking stays; new ones refused | — |
| R9 | Unblock the room | Shows again on the next search | — |

Earlier: 10 Dec ALT-03/04 (a stop-sale day hides the room, the other room stays on sale) passed. ALT-05 found KAN-240 (an On request day hid the room), marked Complete 13 Dec. The **booking flow** for On request (status, supplier confirm or decline, voucher, credit) was never tested.

### Price layers stacked: price rule → our markup → agent markup → sub-agent markup

Room cost 100 in every row. For each row I work out the expected number by hand and check it in four places: the B2B search, checkout, the booking (agent view and sub-agent view), and the ERP reservation (cost, sell, margin and each markup line). Then the invoice and voucher, and the money given back on cancel.

| # | Price rule (Finance) | Our markup | Agent markup | Sub-agent markup | Question to answer |
|---|---|---|---|---|---|
| P1 | +10% | — | — | — | B2B shows 110; ERP cost 100 / sell 110 |
| P2 | +10% | — | +10% | — | Is the agent's 10% on 110 (=121)? What does the ERP reservation save: 110 or 121? |
| P3 | — | +10% | +10% | +10% | 110 → 121 → 133.10 (each on top of the last), or 130 (all on 100)? |
| P4 | +10% | +10% | +10% | +10% | Full chain: what each party sees and what the ERP saves |
| P5 | +10% fixed amount instead of % | mix of fixed and % | | | Order of fixed vs % |
| P6 | Same as P4, then booking cancelled | | | | Refund and penalty: on which price? |
| P7 | Same as P4, other currency (USD agent) | | | | Rate conversion at which step, rounding |
| P8 | Same as P4, with a promotion and a mandatory add-on | | | | Do markups apply to the add-on and the discount? |

Earlier, each layer was tested alone:
- price rules on 26-27 Dec (booking 000848 with the rule only)
- agent "My Customers" markup on 10 Dec (it adds a Sell price but doesn't change net)

The layers were **never stacked**, a sub-agent was never used, and a stacked price was never checked in the ERP reservation. The owner has to confirm the order (on top of each other, or each on the base).

### Promotions on the contract: single, stacked, value added

Room 100 a night on every row. Each row is checked on the B2B search, at checkout, in a real booking, in the ERP reservation (promotion line, cost, sell, margin), on the invoice and voucher, and in the refund on cancel.

| # | Promotions | Expected |
|---|---|---|
| PR1 | Discount 10% | 90 |
| PR2 | 10% + 5%, both **combinable, cumulative** | 85 (15% off), as the user expects. Owner to confirm 85 vs 85.50 (5% on 90) |
| PR3 | 10% + 5%, combinable **non-cumulative** | Only the best one: 90 |
| PR4 | 10% + 5%, one set to **best offer only** | 90, never both |
| PR5 | 10% + Stay 4 Pay 3 | Free night first or discount first: owner to confirm the order; compare with PB2B-87 |
| PR6 | 10% + value added (free transfer / meal upgrade / room upgrade) | Price 90, and the free item shown on B2B, the reservation, the voucher |
| PR7 | Promotion outside its booking window or stay window | Not applied; partly-inside stays get it only on the nights inside |
| PR8 | 10% + 5% with price rule +10%, agent markup, sub-agent markup | Order: promotion on cost first, then the rule and the markups? Owner to confirm |
| PR9 | Promotion set to one market only (Indian Subcontinent), agent on GCC | Not applied |
| PR10 | Booking with stacked promotions, then dates changed outside the window | Promotion removed, new price charged |

Earlier:
- 10 Dec: 10% + 5% = 15% was correct on the B2B **search** only (Creekside 43/44).
- 23 Dec: Stay 4 Pay 3 + 5% non-cumulative was stacked anyway (PB2B-87).
- Never tested: stacked promotions through a booking, the ERP reservation, invoice and refund, combined with markups, or tied to a market.

### Reservation must show WHICH rule, markup and promotion applied (user, 27 Dec)

Check this for every booking in P, PR and A. The ERP reservation must show, per service line:
- the **price rule** that applied (name or code, % or amount) and the amount it added
- **each markup**: ours, the agent's, the sub-agent's, with its % and amount
- **each promotion**: name, type (discount, stay-pay, value added), % and amount, and whether it was combined
- cost, each step, and the final sell, so the money can be traced from 100 to the price the agent paid

If any of this is missing from the reservation, it is a **bug** and gets raised (user's words: "raise a bug as a bug").

### UI/UX on every screen the matrix touches

| # | Check |
|---|---|
| X1 | Column widths: too wide or too narrow, text cut off, columns not lined up with their headers (1366 and 1920 wide) |
| X2 | Same kind of screen looks the same (Supplier vs Agent, list vs list) |
| X3 | B2B room card: add-ons, "On request", market price laid out clearly |

Earlier partial checks: 15 Dec crawl (KAN-279 lists too wide at 1366), 23 Dec column alignment (KAN-430/431/442). Column widths were never checked column by column.

## Before running

- Expected results marked "to confirm" go to the owner as questions first.
- This run creates a supplier, contract and allotment on DMC and changes the agent's markets. A booking is made only where a row needs one, and it gets cancelled.
