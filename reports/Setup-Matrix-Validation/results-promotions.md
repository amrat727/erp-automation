# Setup matrix: promotions (PR1-PR10), 27 Dec 2026

Fork 4 of 5. All checks were done on DMC, through the screens first, with the API used only to confirm.

**Test hotel:** Al Ras Heritage Inn (supplier 603), contract 236. Superior AED 100/night, Deluxe AED 150 (double, BB).

**Agent:** Blue Lagoon Travels AG-00832 (market Indian Subcontinent, currency USD at AED ÷ 3.6725), used through "Work as Another Agent".

**Stay dates:** only 15-24 Apr 2027, plus PR10, which moved a booking to 13 Apr. No price rule was live on 13 Apr by then.

**Contract check:** creating and approving the 14 promotions did **not** send contract 236 back to Draft. It stayed Approved (status 2) throughout: PASS.

## Promotions created (Supplier > Al Ras Heritage Inn > Products > Promotions, on the screen)

All were created with sale window 27 Dec 2026 – 24 Apr 2027 (except 78), on contract 236, and set to Approved.

| id | Name / code | Setup | Stay | Row |
|---|---|---|---|---|
| 65 | Al Ras Spring Saver 10% · ARH-SS10 | discount 10%, not combinable | 15 Apr | PR1 |
| 66 | Al Ras Flash Sale 5% · ARH-FS05 | 5%, not combinable | 18 Apr | PR4 |
| 74 | Al Ras Weekend Deal 10% · ARH-WD10 | 10%, combinable (with nothing) | 18 Apr | PR4 |
| 67 | Al Ras Creek Week 10% · ARH-CW10 | combinable, **non-cumulative** | 16 Apr | PR2 |
| 69 | Al Ras Partner Bonus 5% · ARH-PB05 | combinable with 67, non-cumulative | 16 Apr | PR2 |
| 71 | Al Ras Early Spring 10% · ARH-ES10 | combinable, **cumulative** | 17 Apr | PR3 |
| 72 | Al Ras Loyalty Extra 5% · ARH-LE05 | combinable with 71, cumulative | 17 Apr | PR3 |
| 68 | Al Ras Easter Week 10% · ARH-EW10 | combinable, non-cumulative | 19 Apr | PR8 |
| 70 | Al Ras Easter Extra 5% · ARH-EX05 | combinable with 68 | 19 Apr | PR8 |
| 73 | Al Ras Creek Explorer 10% + Free Transfer · ARH-CE10 | 10% + Transfer free (one way) + Value added "Complimentary abra ride and Al Fahidi heritage walking tour" | 20 Apr | PR6 |
| 75 | Al Ras Stay 3 Pay 2 · ARH-S3P2 | stay 3 pay 2, combinable, non-cumulative | 21-23 Apr | PR5 |
| 76 | Al Ras Spring Saver Plus 10% · ARH-SP10 | 10%, combinable with 75 | 21-23 Apr | PR5 |
| 77 | Al Ras India Market Special 10% · ARH-IN10 | 10%, market Indian Subcontinent only | 24 Apr | PR9 |
| 78 | Al Ras Summer Preview 7% · ARH-SV07 | 7%, **sale window starts 1 Feb 2027** | 24 Apr | PR7b (must not apply) |

Note on the SCENARIOS.md wording: PR2 and PR3 there were written as "cumulative = 15%" and "non-cumulative = best only". The form has no "best only" choice under Combinable: a promotion that is *not* combinable competes, and the best one wins (that is PR4). So the matrix tested the two real stacking modes (PR2 non-cumulative, PR3 cumulative) plus best-only (PR4).

## Results

Expected values were worked out by hand from AED 100. USD = AED ÷ 3.6725.

| Row | Setup | Expected | B2B search / room row | Checkout | Booking / ERP reservation | Docs / refund | Result | Jira |
|---|---|---|---|---|---|---|---|---|
| PR1 | 10% (65), 15 Apr | AED 90 = USD 24.51 | "Al Ras Spring Saver 10% $27.23 Save $2.72 $24.51" ✓ | "Al Ras Spring Saver 10% · saves $2.72" ✓ | PH261226-DLHVP6, **res 000856**, cost = sell 24.51. Product detail > Booking Detail: "Al Ras Spring Saver 10% · −$2.72". Price Detail: Promotion ID 65, Contract 236 | Invoice / agent invoice / voucher / LPO / confirmation: USD 24.51 (net). No promotion text, which is fine for an invoice. Cancelled: refund USD 24.51, charge 0 ✓ | **PASS** (price). The reservation shows no type, % or stacking (KAN-517) | KAN-517 |
| PR7a | 65 applies on 15 Apr only; stay 14-16 Apr | 100 + 90 = AED 190 | Superior USD 51.74 (orig 54.46), discount only on the 15th ✓; Deluxe 77.60 ✓ | – | not booked (search check) | – | **PASS** | – |
| PR2 | 10% + 5%, combinable **non-cumulative** (67+69), 16 Apr | User expects 15% off = AED 85 (USD 23.15) | USD **23.28** = AED 85.50: Creek Week 2.72 + Partner Bonus 1.23, so the 5% is taken on 90. Sahil (GCC, AED): 85.50, amounts 10 + 4.50 | both lines with savings ✓ | PH261226-E9VPJ6, **res 000857**, 23.28. Booking Detail lists both promotions. **Promotion ID = 67 only** (69 lost) | Cancelled after PR10: refund USD 27.23 (23.28 + 3.95 paid at the change), charge 0 ✓ | **FAIL** against the user's 15% and against the name "non-cumulative" (compounds) | PB2B-87 (comment), KAN-517 |
| PR3 | 10% + 5%, combinable **cumulative** (71+72), 17 Apr | Industry: 5% on the discounted price = AED 85.50. User: 85 | USD **23.14** = AED 85.00: amounts 2.72 + 1.36, so the 5% is taken on 100 | ✓ | PH261226-HAKVKB, **res 000858**, 23.14. Promotion ID = 71 only (72 lost) | Cancelled: refund 23.14, charge 0 ✓ | Gives the user's 85, but under the **opposite** name. Both modes are inverted against their names. **Owner question** | PB2B-87 (comment), KAN-518 (tooltip), KAN-517 |
| PR4 | 5% not combinable (66) + 10% combinable alone (74), 18 Apr | best only: AED 90 = USD 24.51 | USD 24.51, only "Al Ras Weekend Deal 10%" ✓ | – | search check only | – | **PASS** | – |
| PR5 | Stay 3 Pay 2 (75) + 10% (76), non-cumulative, 21-24 Apr (3 nights) | AED 300 − 100 (free night) − 10%. On the base = **170**; sequential = **180**. Owner question | USD **49.01** = AED **180**: Stay 3 Pay 2 27.23 + Spring Saver Plus 5.45 (10% of the 2 paid nights) | – | PH261226-RZWPH3, **res 000861**, 49.01. Promotion ID 75 only | Cancelled: refund 49.01, charge 0 ✓ | System = free night first, then 10% on what is left. **Owner question** (combined with the PB2B-87 inversion) | PB2B-87 (comment) |
| PR6 | 10% + Transfer free + Value added (73), 20 Apr | AED 90 = USD 24.51, and the free items shown everywhere | USD 24.51; the room row shows "Free airport transfer (one way)" and "Includes: complimentary abra ride and Al Fahidi heritage walking tour" ✓ (**PB2B-88 fixed**) | shows only the promotion name and "saves $2.72". **No transfer, no inclusions** | PH261226-EQECC4, **res 000863**. Booking Detail shows only the name and −$2.72. No transfer line, no inclusions | Voucher, LPO, confirmation, agent invoice: **no transfer, no abra ride, no walking tour**. Cancelled: refund 24.51 ✓ | **FAIL** (price OK, free items lost after search) | **KAN-521**, PB2B-89 (comment), PB2B-88 (retest comment) |
| PR7b | 7% with sale window starting 1 Feb 2027 (78), 24 Apr | must not apply | not applied (832 sees only 77; Sahil sees no promotion) ✓ | – | – | – | **PASS** | – |
| PR8 | 10% + 5% (68+70) + price rule HTL-BLT-EASTER10 +10% (agent 832, 19 Apr) | promotions on cost first: 100 → 90 → 85.50, then +10% = AED 94.05 = USD 25.61 | USD **25.61** ✓, but the room row says "**$29.56** Save **$3.95**". Without promotions the agent would pay 110 AED = $29.95, so the saving is $4.34 | 2 lines "saves $2.72 / $1.23" (cost amounts, not marked up) | PH261226-M279D3, **res 000859**: cost 23.28, sell 25.61, margin 2.33 (9.1%). **Sell > Markup = None / 0**. The rule's code and 10% are not shown anywhere. Promotion ID 68 only | Cancelled: refund 25.61, charge 0 ✓ | Price PASS. Reservation **FAIL** (no rule and no promotion breakdown). B2B "was" price **FAIL** | **PB2B-108**, KAN-516 (comment), KAN-517 |
| PR8 agent markup | 832's own portal markup (B2B > Markup > My Customers) | – | **Not possible:** saving while "Working as" says "You're signed in on behalf of Blue Lagoon Travels Pvt Ltd, so you can't change their markup rules. Only Blue Lagoon … can, from their own login." Nothing was saved. There is no 832 login available | – | – | – | **Not tested** (blocked by design; needs a Blue Lagoon login) | – |
| PR9 | 10% for market Indian Subcontinent only (77), 24 Apr | 832 (India) AED 90 = USD 24.51; Sahil (GCC) AED 100 | 832: USD 24.51 "Al Ras India Market Special 10%" ✓. Sahil: AED 100, no promotion ✓ | ✓ | PH261226-FUSJFB, **res 000862**, 24.51, Promotion ID 77 | Cancelled: refund 24.51 ✓ | **PASS** | – |
| PR10 | Booking with stacked promotions (res 000857, 16 Apr, USD 23.28), dates changed on B2B to 13-14 Apr (no promotion) | promotions removed, new price AED 100 = USD 27.23, pay 3.95 | Modify Booking > Change dates: quote "New price $27.23, You pay $3.95" ✓. Paid from the credit line: "Booking changed", new ref PH261226-3PF3SX, AMD-83 ✓ | – | ERP line: 13-14 Apr, cost = sell 27.23, Booking Detail no longer lists the promotions ✓. **Price Detail still shows Promotion ID 67** | refund on cancel 27.23 ✓ | Price **PASS**, data **FAIL** (stale Promotion ID) | **KAN-526** |

## "Which promotion applied" on the reservation (user requirement)

| Where | What is shown |
|---|---|
| Itinerary grid line | nothing (product name, board, cost, sell, status) |
| Line > Product detail > Booking Detail | each promotion's **name** and **amount** (e.g. "Al Ras Easter Week 10% · −$2.72", "Al Ras Easter Extra 5% · −$1.23") |
| Line > Product detail > Price Detail | Contract ID 236, **one** Promotion ID (the first promotion only); Markup None / 0 even when a price rule added 10%; Discount 0 |
| Pricing tab | Sell / Cost / Margin only |
| Invoices, voucher, LPO, confirmation | net price only, no promotion and no free items |

**Missing:**
- promotion type and %
- all promotion ids
- whether the promotions were stacked, and in which mode
- the contract rate before promotions
- the price rule code and its %
- the markup amount

Raised as KAN-517 (promotions) and as a comment on KAN-516 (price rule, raised by the pricing fork).

## Jira

| Key | What |
|---|---|
| KAN-517 | Reservation with stacked promotions keeps only one Promotion ID; no type, %, or stacking mode shown |
| KAN-518 | "When stacked" tooltip never says what Cumulative / Non-cumulative do |
| KAN-521 | Free transfer and value-added items from a promotion are lost after booking (reservation, voucher, LPO, confirmation) |
| KAN-526 | After a date change out of the promotion window, Promotion ID stays 67 |
| PB2B-108 | With promotions + a price rule, the B2B "was" price and the saving are wrong ($29.56 / $3.95 instead of $29.95 / $4.34) |
| PB2B-87 (comment) | Re-checked: still wrong, and Cumulative is inverted too (non-cum 85.50, cum 85.00); Stay/Pay case; owner question |
| KAN-516 (comment) | Second case: rule HTL-BLT-EASTER10 on top of 2 promotions, Markup None / 0 on res 000859 |
| PB2B-88 (comment) | Retest: Transfer free + Value added now visible on the B2B room row (fixed) |
| PB2B-89 (comment) | Retest: checkout shows board + discount promotions (fixed); free transfer / inclusions still missing |

Not raised again (already open):
- KAN-407 (no success message after saving a promotion)
- PB2B-102 (cancel while "Working as" fails); for that reason the bookings were cancelled in the ERP

Observed, not a bug: "Combinable with" is stored one-way (67 has [], 69 has [67]), but both still stacked on B2B.

## Owner questions

1. 10% + 5%: the user expects AED 85 (15% off). Today "Cumulative" gives 85.00 and "Non-cumulative" gives 85.50, the opposite of the usual meaning. Which mode should give 85? (PB2B-87)
2. Stay 3 Pay 2 + 10%: is the free night taken first, then 10% on the paid nights (system: AED 180), or are both worked out on the full price (AED 170)?
3. Price rule with promotions: the system takes the promotions off the cost first, then adds the rule's 10% (AED 94.05). Is that the intended order?

## Bookings (all B2B as AG-00832, 2 adults, Superior Room, all cancelled at the end in the ERP with full refund)

| Res | Ref | Stay | Guests | Paid | Row |
|---|---|---|---|---|---|
| 000856 | PH261226-DLHVP6 | 15-16 Apr | Mr Arjun / Mrs Neha Kapoor | 24.51 | PR1 |
| 000857 | PH261226-E9VPJ6 → PH261226-3PF3SX | 16-17 Apr → 13-14 Apr | Mr Rohit / Mrs Priya Malhotra | 23.28 + 3.95 | PR2, PR10 |
| 000858 | PH261226-HAKVKB | 17-18 Apr | Mr Karan / Mrs Sneha Bhatia | 23.14 | PR3 |
| 000859 | PH261226-M279D3 | 19-20 Apr | Mr Aditya / Mrs Kavya Menon | 25.61 | PR8 |
| 000861 | PH261226-RZWPH3 | 21-24 Apr | Mr Nikhil / Mrs Pooja Verma | 49.01 | PR5 |
| 000862 | PH261226-FUSJFB | 24-25 Apr | Mr Varun / Mrs Ishita Saxena | 24.51 | PR9 |
| 000863 | PH261226-EQECC4 | 20-21 Apr | Mr Siddharth / Mrs Ananya Rao | 24.51 | PR6 |

## Clean-up

- Price rule 26 HTL-BLT-EASTER10 was deleted on the Price Rules screen. DELETE returned 204 and the list is now empty.
- No agent markup was changed (the save was refused while working on behalf).
- Promotions 65-78 were sent **Back to draft** on the screen: 14 × PUT …/status 204. API now shows status 0 (Draft) for all 14. A B2B re-search as 832 on 15, 16 and 24 Apr shows Superior USD 27.23 (AED 100) with no promotion, so nothing applies any more.
- Contract 236 is still Approved (status 2).
- All 7 reservations are Cancelled (API confirmed), each with a full refund and charge 0.

## Screenshots (shots/, prefix PR)

- Promotion form: PR-form*.png, PR-create-*.png, PR-saved-*.png, PR-status-*.png
- Search: PR1-search-832.png, PR7a-partial-832.png
- Bookings: PR<n>-book-card/rooms/checkout/confirmed.png
- Reservations: PR1-856-*.png, PR8-859-pd-*.png, PR6-863-pd-*.png, PR10-857-pd-*.png
- Documents: PR1-856-*.png, PR6-863-Service_voucher.png, PR6-863-LPO_purchase_order_.png
- Price rule: PR8-rule-form.png, PR8-rule-after.png
- Markup refusal: PR8-markup-set-after.png
- Date change: PR10-quote-*.png, PR10-pay-*.png
- Cancellations: PR-res<id>-cancel-dialog.png, PR-res<id>-cancelled.png

Scripts: scripts/setup-matrix/pr-*.mjs and pr8-*.mjs; B2B scripts: b2b-automation/scratch/mx27/pr-*.mjs.
