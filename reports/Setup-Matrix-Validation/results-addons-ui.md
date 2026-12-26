# Setup matrix: supplier add-ons (A1-A8) and UI/UX (X1-X3), 27 Dec 2026

Fork 5 of the setup-matrix run. DMC company, realistic data only.

- **Supplier:** Al Ras Heritage Inn (603), contract 236, allotment 52.
- **Stay dates:** only 25-30 Apr 2027.
- **B2B agent:** Blue Lagoon Travels (AG-00832), reached through "Work as Another Agent".
- **Prices:** AED is converted to USD at 0.27229 (1 USD = AED 3.6725).

## Setup made through the screens (all removed at the end)

**Core > Addons:** I created 55 "Dhow Creek Dinner Cruise", 56 "Early Check-in (from 0800)" and 57 "Airport Transfer (Private Sedan)". The colon in "08:00" is not saved, a known Addon name issue. These three stay in Core as realistic master data.

**Supplier 603 > Configuration:**
- Available addons: 55, 56, 57 and 47 (Romantic Room Decoration).
- Extras sheet in AED. "Sale from – to" (the booking window) was left empty. The row From–To limits the stay dates to 25-30 Apr 2027.

| # | Extra | Stay dates | Rooms | Mand. | Apply on | Charge | Adult / Child / Infant |
|---|---|---|---|---|---|---|---|
| 9 | Dhow Creek Dinner Cruise | 26 Apr 2027 | All | Yes | Pax | Per night | 250 / 125 / 0 |
| 10 | Airport Transfer (Private Sedan) | 25-30 Apr 2027 | All | No | Room | Once per stay | 120 |
| 11 | Early Check-in (from 0800) | 25-30 Apr 2027 | Deluxe Creek View only | No | Room | Once per room | 150 |
| 12 | Romantic Room Decoration | 30 Apr 2027 | All | No | Room | Once per room | 200 |

**Cleanup:** all 4 rows and the 4 addon links were removed through the screen (Edit > Remove row / chip > Save). The API confirms it: GET /suppliers/603/extras?serviceTypeId=68 returns `rates: []`, and the supplier returns `addonIds: []`.

## Results

| Row | Setup | Expected | Actual | Result | Jira |
|---|---|---|---|---|---|
| A1 | Mandatory dinner on 26 Apr, Superior 25-27 Apr, 2 adults | Price includes the dinner; the extra is ticked and cannot be removed | Total $190.61 = room AED 200 ($54.46) + 2 × AED 250 ($136.15). The room card says "Includes Dhow Creek Dinner Cruise". The panel says "Included" and its checkbox is ticked and disabled; it stays ticked when clicked. | PASS | – |
| A2 | Optional transfer | Offered, chosen by the agent | "+ $32.68" (AED 120) appears in Add extras and is added when ticked | PASS | – |
| A3 | Deluxe with both optional extras, booked | Every add-on with its price on checkout, the ERP reservation and the documents | Checkout lists dinner $136.15 (included), transfer $32.68 and early check-in $40.84. Booking 000852 = USD 291.35. The ERP Itinerary > ADD-ONS · 3 shows all three with prices. Every document lists them (see the KAN-412 retest). | PASS, with 3 bugs | KAN-522, PB2B-111, KAN-523 |
| A3a | Charge "Once per stay" | Label "Once per stay" | The B2B panel, the ERP add-on line and the voucher / LPO all say "Once per room" / "(per room)". The amount is right. | FAIL | KAN-522 |
| A3b | Panel total vs charged | Same total | Panel "Price with extras" $291.36, while the room and checkout show $291.35. With the transfer only: $250.52 vs $250.51. | FAIL | PB2B-111 |
| A4 | Decoration only on 30 Apr | Not offered for 25-27 Apr; offered for 29 Apr–1 May | 25-27 Apr: not offered. 29 Apr–1 May: offered at "+ $54.46" (AED 200). The dinner (26 Apr only) correctly does not apply to that stay. | PASS | – |
| A5 | Early check-in on Deluxe only | Only on the Deluxe room | +$40.84 on Deluxe Creek View, absent on Superior | PASS | – |
| A6 | Adult / child / infant prices | Child at the child price; infant free | 1 adult + child aged 8: dinner $102.11 = AED 250 + 125, PASS. 2 adults + child: hotel not returned (room capacity is 2, so expected). 2 adults + infant: the hotel is **not returned**, because the room occupancy rows (Core defaults) allow 0 infants. The infant price could not be checked without changing rooms 230/231, which other forks use. | Partial | Owner question 1 |
| A7 | Transfer changed optional → mandatory after a search | On the next search it is included, locked and priced in | Superior 25-27 Apr went from $190.61 to $223.28 (+$32.67). The card says "Includes Dhow Creek Dinner Cruise, Airport Transfer". The panel shows it ticked and disabled. Booking 000852, made before the change, kept its price. I set it back to optional afterwards. Audit History logs each Mandatory on/off. | PASS | – |
| A8 | Cancel 000852 in the free period | Full refund including the add-ons; credit restored | **B2B cancel failed:** the dialog promised "Cancelled now when you confirm", but the confirm answered "needs agency approval". Amendment AMD-75 was created as Failed (known bug PB2B-102, comment added). **ERP cancel:** status chip > Cancelled. The first try answered "Pilot.Business isn't answering"; the retry worked, refunding USD 291.35 with charge 0. Credit note CN-000852 was issued. B2B now shows "Cancelled, $291.35 refunded to your credit line". | PASS (ERP); B2B is known | PB2B-102 (comment), KAN-523 |
| KAN-412 retest | Add-ons on documents | Listed on every document | Listed on Itinerary, Customer invoice, Agent invoice, Service voucher, LPO, Booking confirmation and Payment statement. The Credit note is the only document missing them. | Fixed (comment added) | KAN-412, KAN-523 |
| KAN-410 retest | Extras audit | Every extras change in History | Supplier Configuration > History shows the addon links, the extras sheet, the 4 rows created and each Mandatory on/off | Fixed (extras part, comment added) | KAN-410 |
| Audit of add-ons on the reservation | – | – | Known open bug KAN-405 (Reopened). Not raised again. | Known | KAN-405 |
| X1 | Column widths, at 1366 and 1920 px | No cut text without a tooltip; no needless empty space | **Contracts list at 1366:** names are cut ("Al Ras Heritage Inn Spring 202…") with no tooltip, so contracts of one hotel cannot be told apart. **Extras table:** see X2. **Reservation itinerary:** Product/Room is cut at both widths but has a tooltip, so it is OK. **B2B room card:** the "Includes …" line is cut at 1366/1500 but has a tooltip, so it is OK. | FAIL (2) | KAN-524, KAN-525 |
| X2 | Tables fit their box; headers line up | – | **Supplier Configuration > Extras at 1366:** the table is 1173 px wide in a 1091 px card, so the Infant column is behind a sideways scroll and the add-on name and room chip are cut. At 1920 it is still 16 px too wide. Other header/cell mismatches the script reported (Mand. column, Cost/Sell boxes) look aligned on screen, so they are not bugs. | FAIL | KAN-525 |
| X3 | Sibling-screen parity and B2B layout | – | The B2B results, room card, extras panel, checkout and booking page have no broken layout at 1366 or 1920. The Price Rules list Description cut is already raised (KAN-507, another fork). The Reservations list Name cut is known (KAN-397). Header-cut flags were false alarms (MUI sort-icon boxes). | PASS, apart from X1/X2 | – |

## Booking

| Booking | ERP | Guests | Stay | Total | Status |
|---|---|---|---|---|---|
| PH261226-VBBY26 | 852 (line 609) | Mr Rahul Desai, Mrs Kavita Desai (ref DESAI-APR27) | Deluxe Creek View BB, 25-27 Apr 2027 | USD 291.35, on the credit line | Cancelled 27 Dec. Refund 291.35, CN-000852, AMD-75 (failed B2B attempt) |

## Owner questions

1. **Infants:** a search for 2 adults + 1 infant (under 2) does not return Al Ras Heritage Inn, because the room occupancy rows allow 0 infants. The owner's rule is that an under-2 does not count toward capacity. Should a room with Infants 0 still accept one infant (a cot), or must Infants be set on every room?
2. **Checkout header:** "9 traveller details to fill" counts form fields (title, names, e-mail, dial code, mobile), not travellers. Is that wording intended?

## Missing fields (for the user, not Jira)

- The B2B booking page (#000852) names the add-ons but shows no price for each (checkout and the invoice do).
- Extras still have no supplier cost: the ERP line Cost and the itinerary COST column stay empty (already told to the user on 23 Dec).

## Screenshots (shots/)

- **A- (add-ons):**
  - A1-A7 B2B screens: `A1-A3-superior-2A-*`, `A3-deluxe-2A-picked-*`, `A3-book-deluxe-*`, `A4-30apr-decoration-*`, `A6-*`, `A7-transfer-now-mandatory-*`
  - Setup: `A-core-addon-*`, `A-config-*`
  - ERP reservation: `A3-res852-*`
  - Documents: `A-docs-A3-852b-*`, `A-docs-A8-852-*`
  - Cancel: `A8-852-*`
  - Configuration edits: `A-edit-extra-*`
  - Audit: `A-audit-extras.png`
- **X- (UI/UX):**
  - ERP screens at both widths: `X-<screen>-1366.png` / `-1920.png`
  - B2B: `X-b2b-1366-*`, `X-b2b-1920-*`, `X-b2b-booking-852-*`
  - Hover checks: `X-hover-*`

## Scripts

- `scripts/setup-matrix/`: `a-core-addons.mjs`, `a-config.mjs`, `a-edit-extra.mjs` (MAND=1|0, CLEAR=1), `a-audit.mjs`, `x-inspect.mjs`, `x-erp-ui.mjs`, `x-hover.mjs`
- `scratch/mx27/`: `a-res-screen.mjs`, `a-docs.mjs`, `a-res-status.mjs`
- `b2b-automation/scratch/mx27/`: `a-b2b.mjs` (W, INSPECT, HOVER, CHECKOUT, MODE=pay), `a-cancel.mjs`, `x-b2b-booking.mjs`
- Run with your own session copies: `SESSION_FILE=playwright/.auth/session-fork5.json` (ERP) and `playwright/.auth/b2b-fork5.json` (B2B). Sessions shared between forks kept being signed out.
