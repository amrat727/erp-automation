# Setup matrix: On request / Blocked (rows R1-R9)

**Date:** 27 Dec 2026, on DMC.
**Agent:** B2B AG-00832 Blue Lagoon Travels (Sahil, "Work as Another Agent").
**Hotel:** Al Ras Heritage Inn: supplier 603, contract 236, allotment 52.

**Allotment 52 set-up (1-24 Mar 2027)**
- Superior Room (230): 6 rooms a night.
- Deluxe Creek View Room (231): 3 rooms a night, except:
  - 10-12 Mar: **On request** (0 units).
  - 15-17 Mar: **Stop sale**.
  - 20 Mar: no Deluxe day at all.

**Owner rules used**
- Blocked / Stop sale: the room is hidden.
- On request: the room is shown as "On request" and can be booked. The supplier then confirms.

Scripts are in `scripts/setup-matrix/` (`r-*.mjs`, `r7-race.mjs`). Screenshots are in `shots/` with the prefix `R`. Records are in `records-onrequest.json`.

## Summary

| Row | What | Result | Jira |
|---|---|---|---|
| R1 | Book an On request room | **FAIL (partly)**. The status is right (B2B and ERP both On Request, allotment not used), but B2B never shows "On request" before booking, a voucher is issued, and a "Booking confirmed" e-mail goes out | PB2B-103, PB2B-104, KAN-514 |
| R2 | Supplier confirms in ERP | **PASS with gaps**. Confirmed on ERP and B2B, and the audit has the note. The agent gets no notification, and there is no field for the supplier's confirmation number | PB2B-105 |
| R3 | Supplier declines | **FAIL**. The reservation stays On Request, the credit is not given back, and the booking cannot be cancelled anywhere | KAN-515 (+comment) |
| R4 | 3 nights, 1 open + 2 On request | **PASS**. Booked as On Request. Only the open night used allotment | (KAN-519 on cancel) |
| R5 | Blocked stay | **PASS**. Deluxe hidden on B2B and in ERP Product Search. Superior shown | - |
| R6 | 1 blocked night in 3 | **PASS**. Deluxe hidden for 14-17 Mar. Superior shown | - |
| R7 | Block while the B2B search is open | **PASS with bug**. Booking refused, nothing charged, but the message is wrong ("price has expired") and checkout says "Ready to book" | PB2B-106 |
| R8 | Block after a booking exists | **PASS**. 000853 (and 000855) stayed Confirmed and their used units were kept | - |
| R9 | Unblock | **PASS**. Deluxe shown again on B2B for 5-7 and 21-23 Mar at $81.69, with units back to 3 | - |
| Clean-up | Cancel all bookings | Instant bookings refunded. On Request bookings **not refunded**, and the voucher for a cancelled booking is back | KAN-519, PB2B-109, KAN-393 (comment) |

## Row details

### R1: Book an On request room
- **Setup:** Deluxe 10-12 Mar = On request.
- **Steps:**
  1. B2B search 10-12 Mar, 2 adults > Al Ras > See rooms > Book Deluxe.
  2. Guests Mr Arjun / Mrs Neha Kapoor > Pay from credit line.
- **Expected:** The room is shown as "On request" before booking. After booking, B2B and ERP both say On request, and no allotment unit is used.
- **Actual on B2B:**
  - The search answer has `onRequest: true`, but the room list shows a normal **Book** button with no label.
  - Checkout says "Ready to book" and "Held with the supplier" (PB2B-103).
  - After paying: "Booking received … Requested", and the booking page says **On Request**. OK.
  - Documents gives a **Service voucher** VCH-000849-606, "Status On Request", "present this voucher at check-in" (PB2B-104).
- **Actual in ERP:**
  - Reservation 849 is **On Request**, line 606 On Request. OK.
  - Allotment 10-11 Mar used 0. OK.
  - ERP Product Search does show "On request — the hotel confirms the booking." (B2B does not).
  - The audit shows an e-mail "**Booking confirmed** to arjun.kapoor@example.com" sent at booking time (KAN-514).
- **Booking:** 000849 / PH261226-89G52T, USD 81.69.
- **Shots:** R1-explore-rooms, R1-book-checkout, R1-book-done, R1-erp-res849, R1-erp-ps-onrequest, R1-voucher-849-while-on-request.pdf.

### R2: Supplier confirms
- **Steps:** ERP > Reservation 849 > Itinerary > Change Status > Confirmed, note "Hotel confirmed by e-mail … ref ARH-0310-KAP" > Save 1 change.
- **Actual:**
  - Toast "1 product updated · reservation Confirmed".
  - B2B shows **Confirmed**.
  - Audit History has the change and the note.
  - No B2B notification, no e-mail (PB2B-105).
  - The Change Status dialog has no field for the supplier's confirmation number. This is a missing field, so it goes in your list, not Jira.
  - Allotment still not used after the confirm (owner question 2).
- **Shots:** R2-confirm-dialog, R2-confirm-after, R2-b2b-after-confirm, R2-erp-audit, R2-b2b-notifications.

### R3: Supplier declines
- **Booking:** 000850 / PH261226-FZ4Q6E, Mr Vikram / Mrs Lakshmi Iyer, Deluxe 11-12 Mar, USD 40.84.
- **Steps:** ERP > Change Status > **Failed** (there is no "Rejected"), note "Al Ras Heritage Inn declined …".
- **Actual:**
  - Toast "reservation **On Request**". The reservation stays On Request on ERP and B2B.
  - B2B still says "we'll confirm them with the supplier".
  - B2B payment box: "Total $0.00" and also "$40.84 to settle".
  - The agent credit is not released.
  - Clean-up: a Failed line can only change to "Pending" in the ERP. B2B "Cancel Booking" and the line "Cancel" are disabled. **The booking cannot be closed. USD 40.84 stays on credit** (KAN-515 + comment).
- **Shots:** R3-decline-dialog, R3-decline-after, R3-b2b-after-decline, R3-stuck, R-cleanup-850-error.

### R4: 3 nights with On request nights
- **Booking:** 000851 / PH261226-KPY5NV, Mr Rahul / Mrs Anita Nair, Deluxe 9-12 Mar (9 open, 10-11 on request), USD 122.53.
- **Actual:** The reservation is On Request. 9 Mar Deluxe used 1; 10-11 used 0. **PASS.**

### R5 / R6: Blocked stay / one blocked night
- **R5, 15-17 Mar:** B2B shows Superior only. ERP Product Search (Blue Lagoon) shows Superior only, USD 54.46. **PASS.**
- **R6, 14-17 Mar:** B2B shows Superior only. **PASS.**
- **Extra:** the 20 Mar Deluxe day with 0 units was not saved as a day, so Deluxe is hidden on 19-22 / 20-21 Mar. Superior is shown.

### R7: Block while the agent's search is open
- **Steps:**
  1. B2B search 5-7 Mar; Deluxe is shown.
  2. ERP Allotment 52 > Add Date Range: Deluxe 5-6 Mar, Stop sale > Save (PUT 204).
  3. Back on the old B2B page: Book > guests (Mr Deepak / Mrs Shalini Menon) > Pay.
- **Actual:**
  - Checkout opened showing "Ready to book" ($81.69), although /checkout/terms already said "OnRequest" with no price.
  - Pay was refused with 409 "**This price has expired — search again**". No booking was made and nothing was charged (PB2B-106).
- **Note:** the first R7 attempt (21-23 Mar) ran with an expired ERP session, so the block was never applied. That run made booking 000855 (Joshi). It was cancelled and refunded.
- **Shots:** R7-b2b-before-block, R7-block-row, R7-block-after, R7-b2b-after-book-click, R7-b2b-after-continue.

### R8: Block after a booking exists
- **Bookings in place:** 000853 (Rao, Deluxe 22-23 Mar, Confirmed) and 000855 (Joshi, 21-23 Mar, Confirmed).
- **Steps:** ERP Allotment 52 > Deluxe 21-23 Mar, Stop sale > Save.
- **Actual:**
  - Both reservations stayed **Confirmed**.
  - Allotment kept the used units (21 Mar used 1, 22 Mar used 2) with balance 0 and blocked. **PASS.**
  - Hiding of a blocked room on B2B was already shown in R5/R6.
- **Shots:** R8-block-row, R8-block-after.

### R9: Unblock
- **Steps:** ERP Allotment 52 > Deluxe 5-6 Mar and 21-23 Mar, units 3, Sale "—" > Save.
- **Actual:**
  - API: 5-6 Mar max 3, bal 3, not blocked.
  - 21-23 Mar max 3, with used units kept (1/2/0, bal 2/1/3).
  - B2B search 5-7 and 21-23 Mar shows Deluxe again at $81.69. **PASS.**
- **Shots:** R9-unblock-5mar-row/after, R9-unblock-21mar-row/after.

## Clean-up (final state)

| Booking | Reservation | Final state | Credit |
|---|---|---|---|
| 000849 Kapoor | 849 | Cancelled | **Not refunded**: "Nothing was charged" + "Payment due $81.69" (KAN-519) |
| 000850 Iyer | 850 | **Stuck On Request / line Failed**, cannot be cancelled | **USD 40.84 still on credit** (KAN-515) |
| 000851 Nair | 851 | Cancelled | **Not refunded**: "Payment due $122.53" (KAN-519) |
| 000853 Rao | 853 | Cancelled | USD 40.84 refunded, credit note |
| 000855 Joshi | 855 | Cancelled | USD 81.69 refunded, credit note |

Cancelled bookings still offer a Service voucher marked "Status Cancelled … present at check-in" (PB2B-109, a regression of PB2B-28). The voucher still shows "Room and meal plan —" (comment on KAN-393).

**Allotment 52, checked by API after the clean-up:** 1-24 Mar 2027 is identical to the original.
- Superior: 6/6 every day.
- Deluxe: 3/3, except 10-12 On request (0), 15-17 Stop sale, 20 Mar no day.
- Used 0 everywhere.

## Owner questions
1. When a hotel declines an On request booking, which status should the ERP user pick? The choices are Failed or Cancelled, and there is no "Rejected". Should the reservation then close by itself?
2. Should confirming an On request booking take (or record) a unit from the allotment? Today it uses none.
3. Is it intended that the agent's credit line is charged at booking time for an On request room, before the hotel confirms?

## Missing fields (for you, not Jira)
- Change Status dialog: there is no field for the **supplier's confirmation number** when the hotel confirms. The line's confirmationCode stays empty.
