# Quotes module: end-to-end validation result (DMC, 23 Dec 2026)

Done as a real sales user (Amrat) through the ERP screens. The API was used only to confirm what a screen showed. All records are realistic and stay on DMC. No mail was sent.

## Records created

| Record | What | State now |
|---|---|---|
| QT-000229 | Sharma family, Dubai 5 nights, 18–23 Apr 2027. Arabian Gulf Holidays LLC, AED. 2 adults + 2 children (5, 11). Heritage Suite BB, evening safari, city tour, dhow cruise. | Accepted → **Booked**. Versions V1–V4. Follow-up 28 Dec. |
| 000828 | Reservation converted from QT-000229 V4. 4 services, AED 8,356.68. | Pending |
| QT-000230 | Clarke couple, Dubai 3 nights, 10–13 May 2027. Thames & Dunes Travel Ltd, **GBP**. | Published |
| QT-000231 | Corniche Corporate offsite, 2 configurations: 12 pax + 1 escort, and 20 pax + 2 escorts + 1 guide. City tour for 12. | Draft |
| QT-000232 | Copy of QT-000229 (Iyer family). | Cancelled, deactivated |

## What works ✅

| Area | Result |
|---|---|
| Add Quote form | Date and Name are required, and nothing is sent when they are empty. On-hold and Blocked agents are not offered (Thames & Dunes offered as control). Pax 0 is raised to 1. |
| Hotel price vs contract | Heritage Suite BB, 5 nights, 2A + 2C (5, 11) = **AED 5,670**. Contract 217 Shoulder rate: Family 840 + child 6–11 at 60 = 900/night × 5 = 4,500, plus BB (2 × 60 + 2 × 30) × 5 = 900, plus 5% VAT 270 = 5,670 ✓. Cancellation policy dates and amounts match the contract (one night 1,134 / 50% / 100%). |
| Child ages | Hotel Rooms & Guests and activity Participants both take child ages. The hotel line keeps childAges [5, 11]. |
| Currency | GBP quote: AED 1,386 ÷ Corporate Rate 4.915 = **£281.99** ✓. Pricing and document are shown in £. |
| Line actions | Remove line asks to confirm and saves. The menu has Edit service, Pickup & Drop-off, Duplicate, Add line below, Product detail, Remove. |
| Markup | Activity markups are right (491.40 + 20% = 589.68). Itinerary, Pricing and Summary totals agree. |
| Versions | Save Version with remarks works. **Bring Back** auto-saves the current state first (V3, V4) and restores lines, prices and markups (V1 = 7,625.88, V2 = 8,356.68). |
| Follow-ups | Add Follow-up saves. Next follow-up shows in Summary and in the list (28 Dec 2026 · Amrat). |
| Publish | Publish works. A change after Publish sends the quote back to **Draft** ("Changing it takes it back to Draft"), so KAN-289 looks fixed. Re-publish works. |
| Document | Print / PDF matches the screen: lines, totals AED 7,625.88, per person 1,906.47, meal plan "Breakfast", one date format. Part of KAN-292 looks fixed. "Price per service" off hides line prices. Print is logged. |
| Status / convert | Accepted enables Convert to Reservation. The reservation got all 4 services with the same cost, markup, sell and child ages. The quote becomes Booked and links to 000828. |
| Copy quote | Copies services and prices. The new quote starts at Draft, version 0, Source "Existing Quote". |
| Cancel / deactivate | Cancel works (no reason asked). Deactivate asks to confirm and turns the Active switch off. |
| List | Quoted Today (6), Last 7 days (18), Last 30 days, Follow-up Due, Search ref ("230" → 1 row) and Search name ("sharma" → 1 row) all work. |

## Bugs raised (16): KAN-374 … KAN-389, epic KAN-13 Quotes, assigned to Sahil

| Key | Priority | Bug |
|---|---|---|
| KAN-374 | High | Edit Markup adds hotel VAT twice: 5,670 + 12% sells at 6,620.40, not 6,350.40, and the 270 VAT is counted as margin (also in GBP on QT-000230). |
| KAN-376 | High | Group quote with 2 configurations adds them up: "32 pax", and "Per person (32 pax) AED 37.41" on the customer document. No price per configuration. |
| KAN-375 | Medium | Edit Markup shows −4.76% / −AED 270 on a hotel line sold at cost. |
| KAN-377 | Medium | Convert to Reservation fills 4 adults / 0 children; the services are for 2 + 2 (5, 11). |
| KAN-378 | Medium | A Cancelled quote can still be published and edited. |
| KAN-379 | Medium | No "Valid until" date on quotes; the document promises to "hold the prices" with no date. |
| KAN-380 | Low | Product Search starts at 2 guests / 2 participants on a 4-pax quote. |
| KAN-381 | Low | Itinerary grid: Partner shows the room name or time; Meal and City are empty. |
| KAN-382 | Low | Activity names doubled ("X · X · 15:00") on the quote, document and reservation. |
| KAN-383 | Low | Printed quotation has no cancellation policy. |
| KAN-384 | Low | Follow-up Due keeps Booked / Accepted quotes. |
| KAN-385 | Low | Follow-up Outcome only lists the quote statuses. |
| KAN-386 | Low | Document shows "4 pax" with no adult/child split; the per-person price averages children in. |
| KAN-387 | Low | Versions list shows no price or time. |
| KAN-388 | Low | Edit Markup breakup and margin don't update while typing. |
| KAN-389 | Low | Add Quote date is empty, not today. |

**Already in Jira, not raised again:**
- KAN-290: Preview fails. Rechecked 23 Dec with the call allowed: POST /quotes/{id}/preview answers 400 "the agent portal (Pilot.Business) isn't picking up requests". (A first try showed "Pilot can't be reached right now", but that was the test's own read-only block, not the system.)
- KAN-316: Ref column cut to "QT-000…". It is cut at 1500 and 1920 px too, not only at 1366.
- KAN-194 (reopened): lines are sold at cost (margin 0) until markup is typed by hand.

## Questions for the owner
1. **Family room and child band.** Contract 217 has a Family (2+2) rate. The system also charges the 6–11 child band (AED 60/night) for the 11-year-old in that family room. Is that intended?
2. **VAT on tours.** Hotels carry 5% VAT as a sell tax, but tours and dhow cruises show no tax ("—"). Should excursions carry VAT too?
3. **Accepting unsent quotes.** A quote can be set to Accepted and converted without ever being sent (send count 0). Is manual acceptance allowed?
4. **Cancelling.** Cancelling a quote asks for no reason.

## Not covered (and why)
- **Send to Customer, "Quoted" and "Re-quoted" stages, Preview.** Pilot.Business is down (setup problem, KAN-290), so these steps never move.
- **Airport transfer on Q1.** Product Search on a quote only has Hotel and Activity tabs. A transfer could only be a manual "Add Product" line, so it was not added.
- **Not done in this run.** Line discount, Re-price all, Audit History, dashboard quote figures, and the agent portal Quotations page.

Files: `bugs-23dec.json`, `jira-map.json`, `records.json`, `shots/`. Scripts: `scripts/quote-validation/`.
