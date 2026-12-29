# Extranet end-to-end validation - result 29 Dec 2026

Suppliers used: Arabian Oryx Tourism LLC (DXB-143, tours) and Bastakiya Courtyard Hotel (DXB-142, hotel). Scenarios: `e2e-scenarios-29dec.md`.
**Status: tour and hotel supplier flows tested. Open: hotel check-in (from 2 Jan), and what waits for fixes (see "Not tested").**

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

## Works for the hotel supplier (Bastakiya)
| Area | Checked |
|---|---|
| Sign-in, menus, rights | All 6 modules and 6 rights available |
| Dashboard and bookings | Counts and totals match the ERP (AED 13,834.25 and USD 640.44, 7 upcoming) |
| New booking | 000891, 3-6 Jan, AED 2,016: in the portal at once, "Arrivals in 7 days" = 1 |
| Selling rules | Nothing sold inside the 3-day release; festive season needs 3 nights |
| Voucher | BCH-61030: "Not yet valid", redeemable from the day before |
| Invoice with VAT | BCH/INV/2027/0006 (1,920 + 96): posted as PI-2026-00014, Approved in the portal. ERP refuses a tax amount without a tax type |
| Payment | AED 500 part payment posted (PAY-2026-00003), 1,516 open |
| Accounts | Both journals balance; supplier balance, ageing and VAT return include them (read through the API) |
| Cancellation | 000889 hotel stay cancelled free, as its terms say; Cancelled in the portal, value removed, can't be invoiced |
| B2B hotel booking | 000892 (22-24 Feb, AED 756, credit line): price = contract less Early Bird 10% plus VAT; allotment used 10 -> 12 -> 10; credit taken and fully returned; Cancelled in the ERP and the portal |

## View-only and restricted ERP users
User "Group", tested in two access groups (switched with the owner's OK, back in Finance Manager afterwards).

| Group | Result |
|---|---|
| Auditor View Only | Sees portal settings, requests and invoices, but has no Edit, Book, Reject, Done or Pay button. The server refuses the change too (403), also on a real invoice and a real request |
| Finance Manager | No Supplier menu; portal settings and change requests refused. The server didn't refuse the three invoice answers (tried on an unknown number), but this role has no screen to use them |

PAPI-186 (rights ignored by the server) is fixed and closed. New: PAPI-202, the View right isn't checked for suppliers, contracts, agents, packages and quotes.

Owner, 29 Dec: supplier invoices are handled in the Accounts section. Checked: Finance > Transactions > Supplier Invoices lists posted invoices and has "Enter Supplier Invoice", but loads no portal invoices. Those are only on the Supplier page (KAN-567).

## New bugs
| Jira | Priority | Bug |
|---|---|---|
| KAN-561 | Highest | Booked portal invoice stays in To Be Invoiced: can be paid twice. Tours and hotels. Also wrong "Cost by Product" and a double cost in the January accrual preview |
| KAN-564 | High | Pay Supplier refused when the supplier's department (Ground Handling) isn't allowed on the accounts. Cause proven: works with "Operations" |
| PAPI-202 | High | User without the View right can read contract rates, supplier IBAN, agents, packages and quotes through the API |
| KAN-567 | High | Finance > Supplier Invoices doesn't show invoices sent from the portal |
| KAN-562 | High | Dhow cruise cost posted to 5100 Hotel Costs |
| PEXT-20 | High | Unconfirmed booking can be invoiced |
| PEXT-21 | High | Booking shows GBP, invoice only takes AED |
| KAN-563 | Medium | Portal actions and ERP answers missing from Audit History |
| PEXT-22 | Medium | Documents: "Open" leads to the dashboard, not to the file |
| KAN-565 | Medium | Redeemed + invoiced service can be cancelled with no warning |
| KAN-566 | Medium | Payment history doesn't say which invoice was settled |
| PEXT-24 | Medium | "Allotment left" counts released rooms: 1,815 in the portal, 1,715 in the ERP |
| PB2B-131 | Medium | B2B checkout hides Country, City and Address again (PB2B-65 came back) |
| PEXT-23 | Low | Two approved hotel invoices show "No booking linked" |

## Old bugs checked again
Looks fixed: PEXT-3, PEXT-11. Half fixed: PEXT-16. Changed, still failing: PEXT-6.
PB2B-113: "Your reference" from the B2B checkout still doesn't reach the ERP (000890, 000892).
PAPI-169: B2B bookings now use the allotment, ERP bookings still don't.
Still there: PEXT-1, 4, 7, 8, 9 (old bookings), 14, 15, 17, 18, 19, KAN-324, KAN-325.

## Missing for the supplier (list for the owner, not in Jira)
- Booking: start time, guide note / special requests, child ages, pick-up point, guest phone
- Invoice: due date after approval, paid status, booking cost next to the amount, a "correct and resend" button on a rejected invoice
- Hotel booking: meal plan, child ages, room occupancy, special requests
- Paid invoices: the portal has no "Paid" status; a fully paid hotel invoice still shows Approved
- ERP review: booking cost and booking status next to the supplier's amount

## Not tested
- Hotel check-in / redemption: first possible on 2 Jan (000891, voucher BCH-61030)
- API checks for the hotel login (no EXTRANET_PASSWORD_547 in .env)
- Adding / changing contracts, allotments, promotions (PEXT-1, 14, 15: the screens don't open)
- Two different ERP users answering at once (only one ERP login available)

## Test records left on DMC
000887 (cancelled, PI-2026-00013, AED 340 of 540 still open after PAY-2026-00004), 000888 (one line cancelled, one Pending), 000889 (cruise confirmed, hotel line cancelled free), 000891 (Bastakiya 3-6 Jan, confirmed, invoiced, AED 1,516 open), 000892 and 000893 (B2B, cancelled free), 000890 (B2B, cancelled free). BCH/INV/2027/0007 (000839) rejected and one landmark request declined at Bastakiya. AO-INV-2026-0188 is rejected for both bookings.
