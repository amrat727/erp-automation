# Retest of the 29 "Ready for Testing" bugs - 17 Dec 2026 (stage v1.0.2, DMC)

Jira updated on 17 Dec with the owner's OK (plan: revalidation-17dec.json).

## Fixed (25) - proposed: Complete
| Bug | What was checked |
|---|---|
| KAN-203 | Visa deal card is live and shows on the B2B Visa search; no "later phase" mark; no Self Drive card |
| KAN-226 | Hotel booked in Product Search (000699): the Cancel dialog fills AED 420 (one night) by itself, as the contract says, and saves a 420 charge line. Note: a hotel line added to the reservation through the itinerary API (000698) keeps an empty charge, "Back-office booking - enter a charge" |
| KAN-246 | Transfer booking 000696: time, pick-up, drop-off, flight and driver note reach the ERP |
| KAN-248 | Paid amendment AMD-62 completed (000697) |
| KAN-252 - 257, 259, 260 | Tooltip texts corrected |
| KAN-258 | The two Priority rules still work in opposite ways, but both tooltips now say so (owner decision: is that enough?) |
| KAN-261 - 269 | Tooltips added on the fields named in the bugs |
| PB2B-39 | Request times and e-mail times use the same format |
| PB2B-49 | Quotes saved in Trip Builder are on the server (QT-000190/191), visible in a new session, open, one line per product |
| PB2B-56 | Transfer checkout creates the booking (000696) |

## Not fully fixed (1) - proposed: back to the developer
| Bug | What is left |
|---|---|
| PB2B-23 | "Terms & details" (booking page) and "All bookings" (dashboard) are still not Title Case |

## Could not be checked (3) - stay in Ready for Testing
| Bug | Why |
|---|---|
| KAN-199 | API had 2 decimals (473 searches / 8 bookings = 59.12); then the ERP lost its link to the portal, so the dashboard tile could not be read |
| KAN-247 | DMC has no price rule, so sell = cost and a split cannot be seen |
| PB2B-25 | Flights are switched off for agent AG-00761 |

## New
- PB2B-69 (B2B-052): quote cancelled in the ERP still shows as open on the portal.
- Question for the owner: after a free cancellation of 000697 the early check-in fee (AED 157.50) stays charged. The cancel dialog did not mention it.
