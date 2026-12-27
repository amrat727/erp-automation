# P2-P4 markup chain: result (27 Dec 2026)

Run after the user gave **Arabian Gulf Holidays LLC (AG-00807)** a portal login (sign-in ID "Arabian") and created the sub-agent **Testing** (sign-in ID amrattest).
- All portal steps were done in the agent's or sub-agent's own login. The user signed in each time; I typed no passwords.
- The ERP was checked on the reservation screens.
- Stay: Al Ras Heritage Inn, Superior, 5-7 Apr 2027, 2 adults, nationality India. Contract cost AED 200 for 2 nights.

| Row | Setup | Expected | Actual | Result | Jira |
|---|---|---|---|---|---|
| P1 again | our rule 28 (10 %) | 220 | 220 / 330 | PASS | – |
| P2 agent markup 10 % (My Customers) | rule + agent 10 % | 242 if stacked, 240 if on base | Room row **242.00 / Cost 220.00** | PASS: stacks on our price | – |
| P2 card price | – | same basis as the rows | Card "From 220" vs row 242 | FAIL | PB2B-115 |
| P2 checkout / credit | – | agent pays 220 | 220; credit 4,183.82 → 3,963.82 | PASS | – |
| P2 reservation 000864 | – | rule + agent markup + customer price shown | Only cost 200 / sell 220 / margin 20 | FAIL | KAN-516, KAN-528 |
| P2 customer invoice | – | 242 | 220 | FAIL | PB2B-112 |
| P2 "Your reference" | AGH-P2-MARKUP | kept | Lost on B2B and in ERP Client reference | FAIL | PB2B-113 |
| P3 sub-agent buy price (All Sub-Agents 10 %) | – | 242 | 242 / 363 | PASS | – |
| P3 sub-agent list | – | shows 10 % | "No markup" | FAIL | PB2B-116 |
| P4 sub-agent own markup 10 % | 3 layers | 266.20 if stacked, 260 if on base | Room row **266.20 / Cost 242.00** | PASS: **every layer stacks** (100 → 133.10) | owner Q6 |
| P4 sub-agent pays | – | 242 from its credit | 242 from its credit (1,000) | PASS | – |
| P4 sub-agent top bar | – | shows credit | Wallet only | FAIL | PB2B-117 |
| P4 customer invoice | – | 266.20 | 242 | FAIL | PB2B-112 |
| P4 reservation 000866 | – | sell 220 / margin 20 / due 220; names the sub-agent | **sell 242 / margin 42 / due from agent 242**; agent credit only −220; no sub-agent name | FAIL | **KAN-527 Highest**, KAN-528 |
| P4 agent's view of 000866 | – | cost 220, markup 22 | "On credit 242 / to settle 242" | FAIL | PB2B-114 |
| P4 Markup Earnings (agent) | – | 22 | Markup earned 22, sub-agent paid 242, your cost 220 | PASS | – |
| P4 sub-agent cancel | – | request → handled | AMD-91 sent; ERP cancel refunds correctly (sub-agent +242, agent +220) but AMD-91 stays "Requested" | FAIL | KAN-529 |
| Markup removal | – | can set 0 | "A markup must be above 0"; empty box works | FAIL (low) | PB2B-118 |

## Clean-up
- **Bookings:** 000864 cancelled by the agent (free, +220). 000866 cancelled in the ERP (sub-agent +242, agent +220). Agent 807 credit is back to 4,183.82.
- **Price rule 28 (HTL-AGH-APR10B):** switched off (isActive false), not deleted.
- **Markups:** agent My Customers, agent All Sub-Agents and sub-agent Hotels all cleared ("No markup").
- **Sub-agent Testing:** credit limit back to 0. The sub-agent and the 807 login are kept; they're the user's.
- **AMD-91:** left open on purpose as evidence for KAN-529.

## Raw notes
Setup
- Price rule 28 HTL-AGH-APR10B: 807, Hotel, Al Ras 603, 10 %, 01-14 Apr 2027 (Finance > Price Rules, saved)
- Portal Markup (807 own login): My Customers Hotels 10 % saved; All Sub-Agents Hotels 10 % saved
- Sub-agent Testing: credit limit AED 1,000 set by 807 (Sub-Agents > Testing > Credit Limit)

Search 05-07 Apr 2027, 2 adults, nationality India (default)
- Before agent markup: Superior 220 / Deluxe 330 (cost 200/300) PASS
- After agent markup 10 %: hotel card "From AED 220"; room row "AED 242.00 / Cost AED 220.00", Deluxe 363 / 330
  => agent markup applied on top of our rule (220 x 1.1 = 242), not on base (240)
  => card shows 220 while room row shows 242 (mismatch)

Booking P2: res 000864 / PH261227-Q9VR3K, Mr Karan Malhotra + Mrs Neha Malhotra, Superior, credit 4,183.82 -> 3,963.82
- Checkout PAY NOW 220 (agent pays its net) OK
- ERP 000864: cost 200 / sell 220 / margin 20 (9.1 %). No price rule name, no agent markup, no customer price 242 anywhere (Summary, Itinerary, Pricing, Accounting)
- ERP Client reference EMPTY although agent typed "Your reference" AGH-P2-MARKUP at checkout; B2B booking page does not show it either
- B2B booking 864: only AED 220; no markup / customer price
- B2B Customer invoice (Documents > Customer invoice, INV-000864): AED 220.00 total -> should be 242 (My Customers markup 10 %)
- Markup Earnings: only sub-agent bookings by design ("Earnings appear once sub-agents pay...")
- Sub-Agents list: Testing shows "No markup" although All Sub-Agents Hotels = 10 %

## P3 / P4 (sub-agent Testing / amrattest, own login)
- Sub-agent search (nationality empty by default, set India): Superior 242 / Deluxe 363 = agent's All Sub-Agents 10 % on 220 PASS
- Sub-agent header shows only "Wallet AED 0.00"; its AED 1,000 credit line is not shown in the top bar (agent's top bar shows Wallet + Credit)
- Sub-agent Markup Hotels 10 % saved -> search room row "AED 266.20 / Cost AED 242.00", Deluxe 399.30 / 363; hotel card "From AED 242"
  => 200 x 1.1 x 1.1 x 1.1 = 266.20: fully stacked (133.10 per 100), each layer on the previous price
- Booking P4: res 000866 / PH261227-HZYKZ5, Mr Vikram Desai + Mrs Anjali Desai, ref typed TST-P4-SUBAG, paid 242 from sub-agent credit (1,000)
- Sub-agent Customer invoice INV-000866: AED 242.00 -> should be 266.20
- ERP 000866: Agent = Arabian Gulf Holidays LLC; sell 242 / cost 200 / margin 42 (17.4 %); Accounting "Due from agent AED 242"
  BUT 807's credit went 3,963.82 -> 3,743.82 = 220 only (API /agent/agents/807/credit available 3,743.82)
  => ERP receivable 242 vs agent credit charge 220; our margin shows 42 instead of 20 (agent's 22 sub-agent markup counted as ours)
- ERP 000866: sub-agent name (Testing / amrattest) appears nowhere; Client reference empty (TST-P4-SUBAG lost)
- Cancel as sub-agent: goes as request "AMD-91" ("Sub-agents' cancellations and changes go to our team as a request"), estimate free
- Clean-up: sub-agent Markup set back (typing 0 refused "A markup must be above 0"; empty box saves = No markup)

## PR8: promotions + our rule + agent markup (27 Dec, Arabian Gulf's own login)

Setup:
- Promotions 68 "Al Ras Easter Week 10%" and 70 "Al Ras Easter Extra 5%" approved again for 19 Apr.
- Price rule **29 HTL-AGH-EASTER10** (+10 %, 807, Al Ras, 19-20 Apr).
- 807 markup: My Customers Hotels 10 % and All Sub-Agents Hotels 10 %.
- Stay: Superior, 19-20 Apr 2027, 2 adults, India. Contract cost AED 100.

| Check | Expected | Actual | Result | Jira |
|---|---|---|---|---|
| Order of layers | promotions on cost, then rule, then markup: 100 → 90 → 85.50 → 94.05 → 103.455 | Room row **103.45 / Cost 94.05**; Deluxe 155.19 / 141.08 | PASS (order) | owner Q11 |
| Rounding | 103.46 (half up, as the rule does 141.075 → 141.08) | 103.45 | FAIL (low) | PB2B-120 |
| "Was" price | 121.00, save 17.55 | 119.41, save 15.96 (card 108.55 / 14.50) | FAIL | PB2B-108 (comment) |
| Card vs row | same basis | card 94.05, row 103.45 | FAIL | PB2B-115 (comment) |
| Checkout | 94.05, both promotions listed | 94.05, both listed with savings, board "Breakfast" shown | PASS | – |
| Credit | −94.05 | 4,183.82 → 4,089.77 | PASS | – |
| B2B booking page | promotions still listed | only "Breakfast" | FAIL | PB2B-119 |
| ERP 000867 | cost 85.50 / sell 94.05 / margin 8.55, both promotions, rule, markup | Money right. Price Detail: Promotion ID 68 only, Markup None/0, rule not named | FAIL | KAN-517, KAN-516, KAN-528 (comments) |
| Customer invoice | 103.45 | 94.05 | FAIL | PB2B-112 (comment) |
| Your reference "AGH-PR8-PROMO" | kept | lost | FAIL | PB2B-113 (comment) |
| Cancel on portal | free, refund 94.05 | free, "AED 94.05 refunded to your credit line", credit back to 4,183.82 | PASS | – |

PR8 clean-up:
- Booking 000867 cancelled (PH261227-KRXK4Z, Mr Suresh / Mrs Lakshmi Pillai).
- Rule 29 switched off (not deleted).
- Promotions 68 and 70 back to Draft.
- Both 807 markups cleared.
