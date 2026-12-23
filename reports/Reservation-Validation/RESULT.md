# Reservation module: end-to-end validation result (DMC, 23 Dec 2026)

Done as a real reservations user (Amrat) through the ERP screens, and checked on the agent portal as Sahil Chauhan. The API was used only to confirm what a screen showed. Supplier money went only to our own hotel Bastakiya Courtyard (supplier 547). No mail was sent.

## Records

| Booking | What | State now |
|---|---|---|
| **000828** | Sharma family, 18–23 Apr 2027, Arabian Gulf Holidays LLC. Converted from QT-000229. Hotel + 3 tours, 2 adults + 2 children (11, 5). | **Confirmed**. Invoice INV-2026-00035 AED 8,356.68 (due 22 Jan 2027). Agent paid AED 4,000. Hotel paid a AED 1,134 deposit. |
| **000829** | Mehra couple, 5–8 Jan 2027, agent Sahil Chauhan. Built from scratch (Build Now). Courtyard Room BB, plus a safari added later. | **Cancelled** 13 days before arrival. Hotel charge AED 945 kept, AED 945 refunded to the agent, hotel paid its AED 945 charge. Settled. |

## What works ✅

| Area | Result |
|---|---|
| Add Reservation form | Travel dates, Agent, Currency and Exchange Type are required. Currency (UAE Dirham) and exchange type (Corporate Rate) fill in from the agent. Build Now / From a Quote / From a Package. |
| Hotel price vs contract | 000829: Courtyard Double 640 (Festive Peak) + 400 + 400 (Winter) = 1,440, plus BB 360, plus 5% VAT = **AED 1,890** ✓. |
| Travellers | Add Traveller with title, date of birth, lead, e-mail, mobile. Ages are worked out at the travel date (11 and 5, matching the quote). Travellers go on every service automatically. Add Traveller is disabled once everyone is named. The "to check" list counts unnamed travellers. |
| Supplier confirmation | Setting a line to Confirmed requires the supplier's confirmation number / PNR. On Request needs none. |
| Booking status | It follows the lines: Pending → On Request (a line on request) → Confirmed (all confirmed) → back to Pending when a service is added after confirmation. |
| Documents | Itinerary, Booking confirmation, Agent invoice, Service vouchers (one per line) and LPO all render. Confirmation numbers, travellers, ages and totals (AED 8,356.68) match the screen. 10 document types; layouts; 6 languages. |
| Money | Invoice posted. Receipt → "Part paid", due AED 4,356.68. Supplier payment against the hotel line → Payable "Part paid", AED 4,536 left. Transactions: cash position 2,866 = 4,000 − 1,134 ✓. |
| Cancellation | The Cancel Reservation dialog works out each line's charge from the contract: hotel 50% = **AED 945**, with the right schedule (one night 630 from 15 Dec, 50% from 23 Dec, 100% from 30 Dec). Safari free. A charge line is added. Supplier charge 945 is shown under Payable. Agent refund and supplier charge payment settle the booking. |
| Agent portal | #000829 shows the same status, price, confirmation number, travellers and reference as the ERP. After cancelling it shows the charge line. |
| List | Ref search ("829" or "000829") works. Quick filters work; see KAN-391 for cancelled bookings in the operational filters. |

## Bugs raised (10): KAN-390 … KAN-397 (epic KAN-14), PB2B-83, PB2B-84

| Key | Priority | Bug |
|---|---|---|
| KAN-390 | Medium | LPO to the hotel says "Meal plan: Room only" for a Bed & Breakfast booking. |
| KAN-391 | Medium | Travelling Now / Arriving Today / Arriving in 7 Days include **cancelled** bookings. |
| KAN-392 | Medium | ERP "Remarks" are shown to the agent as "Notes from our team"; the form gives no warning. |
| KAN-393 | Low | Hotel voucher shows no meal plan, rooms or check-in/out times. |
| KAN-394 | Low | Agent invoice Due date is empty; the agent's 30-day terms are not used. |
| KAN-395 | Low | After a cancellation the Itinerary footer says Total 0.00 while the header says AED 945. |
| KAN-396 | Low | Accounting tab shows "Due on invoices −AED 945" when there is no invoice. |
| KAN-397 | Low | Reservations list cuts Name / Products / Currency at 1366–1500 px. |
| PB2B-83 | Low | Portal: "Everyone is on all 3 services" counts the cancellation charge as a service. |
| PB2B-84 | Low | Portal booking detail doesn't show the hotel's meal plan. |

**Already in Jira, seen again (not raised):**
- KAN-341 / KAN-342: agent invoice drops the VAT; choosing VAT 5% doesn't calculate the tax.
- KAN-345: tours from Product Search have no supplier, so the voucher "Provider" is empty.
- KAN-382: activity names are doubled.
- PB2B-71: a cancelled booking says "PAID IN FULL" and "Travels in 13 days".
- KAN-247: the cancellation charge line has cost = sell.

## Questions for the owner
1. **Past dates.** Add Reservation lets you pick arrival dates in the past (10–12 Dec 2026) with no warning. Are back-dated bookings allowed?
2. **The cancellation charge invoice.** The AED 945 charge billed to the agent is not invoiced automatically. Should cancelling raise an invoice for it (or a credit note when the booking was already invoiced)?

## Not covered
- **Group booking (R3).** Only the form was checked: Group + Room Wise gives a room-type row with adults/children per room and "Add Room". No group booking was created.
- **Not done in this run:** amending dates or room type on a confirmed line, Re-price all, Emails tab (mail is broken on DMC), Feedback forms, Data Retention, Amendment Requests, Storefront bookings.
- **Mistakes in my own run:** the cancellation reason was not typed (my script missed the field), so no reason is stored on 000829. The first document and preview checks failed only because my test blocked the call; they were re-run with the call allowed.

Files: `PLAN.md`, `bugs-23dec.json`, `bugs-23dec-b2b.json`, `jira-map.json`, `records.json`, `known-jira.txt`, `shots/`. Scripts: `scripts/reservation-validation/`.
