# Extranet end-to-end validation - result 29 Dec 2026

Supplier used: Arabian Oryx Tourism LLC (DXB-143, tours). Scenarios: `e2e-scenarios-29dec.md`.
**Status: tour supplier flow tested. Open: hotel supplier, view-only user, and what waits for fixes (see "Not tested").**

API suite: 69 tests, 57 passed, 10 failed, 2 skipped. 9 failures are known bugs, 1 is old test data (000817).

## Works
| Area | Checked |
|---|---|
| Sign-in | Wrong company, unknown supplier, supplier without portal, empty: same neutral message. Lower-case codes work. Session lasts 120 minutes |
| Module switches | All 6 off: menu, dashboard, direct links and server all closed at once. All restored |
| Bookings | On Request, Confirmed and Cancelled reach the portal at once |
| Redemption | Two desks at the same moment: only one wins. Unconfirmed voucher refused |
| Invoice | Send, double-click, under review, reject with reason, resend same number, book, approved with document number |
| Rights | Add / change for contracts, allotments, promotions: two opposite patterns, server refuses exactly what is off; "add" buttons and direct links follow too. Restored |
| Confirmed booking | Date and guests are locked in the ERP, so they can't change under the supplier |
| Several suppliers | 000889 with a second supplier's hotel: the tour supplier sees only its cruise |
| B2B booking | 000890 (AED 360, credit line): in the portal with lead guest and confirmation number; B2B cancellation shows as Cancelled, not invoiceable |
| Two answers at once | Two ERP sessions (same user) reject one invoice: one wins, the other gets "already booked or rejected" |
| Session end | "Please sign in again. Your session ended." (tested with an invalid session key) |
| Change request | Send (double-click = one), Done with a note, the reply shows in the portal |

## New bugs
| Jira | Priority | Bug |
|---|---|---|
| KAN-561 | Highest | Booked portal invoice stays in To Be Invoiced: can be paid twice |
| KAN-564 | Highest | Pay Supplier refused: "2100 isn't used by this department" (tried for this supplier only) |
| KAN-562 | High | Dhow cruise cost posted to 5100 Hotel Costs |
| PEXT-20 | High | Unconfirmed booking can be invoiced |
| PEXT-21 | High | Booking shows GBP, invoice only takes AED |
| KAN-563 | Medium | Portal actions and ERP answers missing from Audit History |
| PEXT-22 | Medium | Documents: "Open" leads to the dashboard, not to the file |
| KAN-565 | Medium | Redeemed + invoiced service can be cancelled with no warning |

## Old bugs checked again
Looks fixed: PEXT-3, PEXT-11. Half fixed: PEXT-16. Changed, still failing: PEXT-6.
Still there: PEXT-1, 4, 7, 8, 9 (old bookings), 14, 15, 17, 18, 19, KAN-324, KAN-325.

## Missing for the supplier (list for the owner, not in Jira)
- Booking: start time, guide note / special requests, child ages, pick-up point, guest phone
- Invoice: due date after approval, paid status, booking cost next to the amount, a "correct and resend" button on a rejected invoice
- ERP review: booking cost and booking status next to the supplier's amount

## Not tested
- Hotel supplier 547 (portal login off, no password set)
- Adding / changing contracts, allotments, promotions (PEXT-1, 14, 15: the screens don't open)
- Paid status in the portal (KAN-564 blocks payment)
- View-only ERP user (needs the "Group" sign-in)
- Two different ERP users answering at once (only one ERP login available)

## Test records left on DMC
000887 (cancelled, PI-2026-00013 AED 540 still open), 000888 (one line cancelled, one Pending), 000889 (cruise confirmed, plus one Pending hotel line at Bastakiya on 18 Feb 2027), 000890 (B2B, cancelled free). AO-INV-2026-0188 is rejected for both bookings.
