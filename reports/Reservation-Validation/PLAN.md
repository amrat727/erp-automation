# Reservation module: end-to-end validation plan (DMC, 23 Dec 2026)

Done as a real reservations user (Amrat) through the ERP screens. The API is used only to confirm what a screen showed. Records are realistic and kept. Supplier money (payments, refunds) only on our own hotel Bastakiya Courtyard Hotel (supplier 547). Mail goes only to @example.invalid; the company mailbox is broken anyway.

## Bookings

| # | Booking | Covers |
|---|---|---|
| R1 | **000828** Sharma family (from QT-000229), 18–23 Apr 2027, 2 adults + 2 children (5, 11), hotel + 3 tours | Name the travellers and put them on services; "to check" list; supplier confirmation per line (conf. no.); status Pending → Confirmed; vouchers and documents vs screen; agent invoice; agent receipt; Accounting tab; Emails; History / Audit |
| R2 | **Build Now** for Blue Lagoon Travels: Mehra couple, Bastakiya Courtyard Room BB, 5–8 Jan 2027 (arrival in 13 days) | Add Reservation form (required fields, wrong input); add hotel by search; price vs contract (Festive Peak, min stay 3); amend (extra service, date change, re-price); cancel inside the 7–13-day window → 50% charge; charge line, credit note, refund |
| R3 | **Group** booking for Corniche Corporate, room-wise, several rooms | Booking type Group, room-wise configuration, rooming list, group totals |

## Checks
1. **Add Reservation form:** required fields, agent list (no Blocked / On-hold), past dates, check-out before check-in, 0 adults.
2. **Prices:** line cost = contract; sell = cost + markup; taxes; totals on Summary / Itinerary / Pricing / Accounting agree.
3. **Travellers:** add, edit, ages vs configuration, link to services, lead traveller.
4. **Statuses:** Pending / On Request / Held / Confirmed / Cancelled at line and booking level; what is blocked once Confirmed or Cancelled.
5. **Documents:** voucher, itinerary, invoice – content vs screen.
6. **Money:** invoice, receipt, due amounts, cancellation charge, refund; journal entries visible.
7. **List:** quick filters (Arriving today / 7 days / Travelling now / Closed / Storefront), column search, widths.
8. **Agent portal:** the booking shows in the agent's Bookings with the same status and price.

Known reservation issues are in `known-jira.txt`; they are not raised again.
