# Setup matrix: stacked pricing (P1-P8). Fork 3, 27 Dec 2026

**Lane:** Al Ras Heritage Inn (supplier 603, contract 236), stays 1–14 Apr 2027 only.
- Superior costs AED 100/night and Deluxe AED 150/night, double occupancy.
- Agent: AG-00807 Arabian Gulf Holidays LLC (AED), reached through *Work as another agent* (Sahil).
- "Our markup" means the Finance > Price Rules rule.
- Records are in `records-pricing.json`. Screenshots are in `shots/` with the prefixes `P-`, `P1-` … `P7-`.

## Setup done on the screens (all restored at the end)
| Step | Screen | Result |
|---|---|---|
| Rate + allotment market Indian Subcontinent for 807 | Agent > Access > Edit > Markets | Saved; API rate/allot = [Indian Subcontinent] |
| 807 must be offered in Work-as | Agent > Overview *Portal access* ON + Access *Can sign in as this agent* = Sahil | Saved |
| Rule HTL-AGH-APR10, 807, Hotel, Al Ras, 10 %, 01–14 Apr 2027 | Finance > Price Rules > Add | Saved (id 24) |

## Results
Expected values are worked out by hand on the 2-night cost: Superior 2 × 100 = **200**, Deluxe 2 × 150 = **300**.

| Row | Setup | Expected | Actual: where checked | Pass/Fail | Jira |
|---|---|---|---|---|---|
| P0 baseline | no rule | 200 / 300 | B2B search 200 / 300 | PASS | – |
| **P1** our markup 10 % | rule 24 | 220 / 330 | B2B search **220 / 330**; room row AED 220; checkout PAY NOW **220**; booked from credit (4,183.82 → 3,963.82) | PASS | – |
| P1 reservation | – | cost 200, sell 220, margin 20 **and the rule name + 10 % = AED 20** | ERP 000854: cost 200 / sell 220 / margin 20 (9.1 %) ✔. **No rule name, no %, no amount anywhere.** Itinerary, expanded line, Pricing, Accounting and docs show none of it; API line 611 `markupType 0, markupValue 0` | **FAIL** | **KAN-516** |
| P1 documents | – | agent sees 220 | Agent pro-forma AINV-000854 220.00 (tax 0, commission 0); voucher VCH-000854-611 (no price, correct); confirmation CNF-000854 220.00 | PASS | – |
| P1 invoice | – | invoice raised | Accounting: Receivable 220 due, **Invoices 0**. Only a pro-forma exists while the booking is unpaid on credit. Known invoicing behaviour, not raised again | note | – |
| **P2** + agent markup 10 % (customer price) | portal Business > Markup | 242 (stacked) or 240 (on base) | **Blocked.** Save as Work-as returns 403 `on_behalf_blocked` ("Only Arabian Gulf Holidays LLC can, from their own login"). The rule is fine, but the page lets you type and preview first | BLOCKED + UX bug | **PB2B-107** |
| **P3** + sub-agent markup 10 % | All Sub-Agents tab | 266.20 stacked / 260 base (for 200) | **Blocked.** 807 has 0 sub-agents. *Add Sub-Agent* needs a Sign-in ID + **Password**, and I may not set credentials. One Sub-Agent tab is disabled | BLOCKED (user) | – |
| **P4** 10/10/10 stacked at booking (agent + sub-agent login) | – | 133.10 per 100 if stacked, 130 if on base | Not reachable without 807's own login + a sub-agent login. **Owner question:** which order is intended? | BLOCKED (user) | – |
| **P5** fixed amount | rule 27 Amount 15 (prio 2), rule 24 off | 215 if per booking/room; 230 if per night | 2 nights: **215 / 315**; 1 night: **115 / 165**. The fixed AED 15 is added **once per room per stay, not per night**. Owner question: is that intended? Amount has no currency (already KAN-504) | PASS (behaviour noted) | – |
| **P6** cancel + refund | 000854, free until 1 Apr 2027 | refund 220, charge 0 | Portal: dialog "No charge, Refund AED 220" → confirm **fails** "needs agency approval" (AMD-78 Failed), same as **PB2B-102** (reproduced). ERP header status → Cancelled: dialog charge 0 / refund 220, PUT 200; portal now *Cancelled · AED 220 refunded to your credit line*, credit **3,963.82 → 4,183.82** | PASS (ERP) / portal FAIL (known) | PB2B-102 |
| **P7** currency | 807 is AED | – | No "Display currency" control was found by that name (an "AED" item sits in the top bar but was not exercised). USD covered with USD agent 832 + temporary rule 25 (10 %, deleted at once): **USD 59.91 / 89.86** = AED 220 / 330 ÷ 3.6725 ✔ | PASS | – |
| **P8** promotion + markup | – | – | Promotion part skipped: fork 4 owns promotions (their rule 26 HTL-BLT-EASTER10 left untouched). Add-ons: fork 5 | SKIPPED (by plan) | – |

## Bookings
- **000854** / PH261226-J34AS4 / chk_98 / ldg_211.
  - Mr Arjun Nair + Mrs Kavya Nair, 5–7 Apr 2027, Superior BB, AED 220.
  - **Cancelled** with a full refund to the credit line.

## Owner questions
1. **Markup order:** our rule → agent markup → sub-agent markup. Is each applied on the previous price (100 → 110 → 121 → 133.10) or each on the base (130)? This could not be measured because both portal layers need the agent's / sub-agent's own login.
2. **Fixed-amount rule:** should it be added per stay per room (system today: +15 once for 2 nights) or per night?
3. **Work-as:** should staff working as an agent be able to cancel that agent's bookings (PB2B-102) and set its markups (refused today)?

## Blocked: what the user needs to do to finish P2–P4
- Sign in to the portal as **AG-00807 itself**: give it a portal login, which needs a password, so the user has to do it.
- Create one sub-agent under 807 (needs a Sign-in ID + password).
- Then set Hotels 10 % on *My Customers* and on *All Sub-Agents*, and book once as 807 and once as the sub-agent.

## Cleanup (confirmed via API, 27 Dec)
- Price rules 24, 25 and 27 deleted on the screen (204). Only fork 4's rule 26 is left.
- Booking 000854 is cancelled.
- 807: `marketIds []`, `allotmentMarketIds []`, `apiAccessEnabled false`, `delegates []`.
- Markups: none saved (`GET /markup = []`). No sub-agent was created.
- Contract 236 was not edited, because an edit would send it back to Draft.
