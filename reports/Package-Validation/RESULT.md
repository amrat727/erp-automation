# Package module: real-user validation result (DMC, 23 Dec 2026)

Done as a product manager building packages and a reservations user selling them, through the ERP screens (user Amrat). The API was used only to confirm what was saved. Agents never saw the test packages: each was published only for the booking tests, then unpublished.

## Records

| Record | What |
|---|---|
| **Package 104** | "Old Dubai Heritage Escape 3 Nights - April 2027". Static, AED 1,450 per person, 1–30 Apr 2027, 2–6 guests, book 7 days ahead (edited to 10 days, max 5). Bastakiya Courtyard Room BB, DXB private sedan, city tour, dhow dinner. 2 highlights, 4 inclusions, 3 exclusions, 3 cancellation rules, notes, terms. |
| **Package 105** | "Dubai Stopover 2 Nights - Rove Downtown, Winter 2026-27". Contracted (priced from contracts), 24 Dec 2026 – 31 Mar 2027, 1–4 guests, book 5 days ahead. Rover Room RO, seat-in-coach transfer, Burj Khalifa ticket. Upgrades: Burj Khalifa View room, BB, private sedan. Alternate hotel: Address Downtown. |
| **Bundle 106** | "Dubai Arrival Essentials - UAE Visa & Private Airport Transfer 2027". Static, AED 420 per person. |
| **Reservation 000830** | Kapoor family (Sahil Chauhan), 2 adults + 1 child, from package 104. AED 4,350, Pending. |
| **Reservation 000831** | Chen couple (Sahil Chauhan), 2 adults, from package 105. AED 1,331.40, Pending. |
| **Quote QT-000233** | Iyer family, 3 people, package 104 added. AED 4,350. |

All three packages are left **unpublished** (still active).

## What works ✅

| Area | Result |
|---|---|
| Add Package form | Opens with a choice: Manual, or AI Generated ("coming soon"). An empty save names all 4 required fields: **KAN-120 fixed**. Currency, cities (13), themes (23 plus "Add new Theme"), price basis per person / per package. |
| Services | City / day / supplier filters. Only contracted services are offered, with the contract dates shown. Hotel: check-in day, nights, meal plan, minimum stars. Transfer: pick-up and drop-off type and place, time. Tour: day and start time. Everything was saved exactly as typed. |
| Policies | Highlights, inclusions and exclusions as lines. Cancellation rules (from/to days before, %) for Static packages; for Contracted packages it says each service follows its own contract. Notes, terms. |
| Detail screen | Overview, Day-wise / Service-wise services, Highlights, Upgrades, Alternates, Policies, Edit. Unpublish asks for confirmation. |
| Package rules when booking | The package picker on Add Reservation, and Add Package on a reservation or quote, show each package that doesn't fit, with the reason: outside the validity dates, fewer than the minimum or more than the maximum guests, wrong number of nights, booked too late ("must be booked at least 5 days before travel — 26 Dec is 3 days away"). Unpublished packages are not offered. **KAN-300 fixed.** |
| Static fixed price | Reservation and quote are sold at 3 × 1,450 = **AED 4,350**, with the message "Sold at its fixed price… spread over its services". **KAN-299 fixed.** |
| Rooming | 2 adults get 1 Double (000831): **KAN-298 fixed.** With 2 adults + 1 child the hotel is kept (000830): **KAN-302 fixed.** |
| Transfer details | Pick-up DXB, drop-off hotel and time 14:30 are carried into the reservation, voucher and LPO: **KAN-309 fixed.** |
| Contracted package | Priced from today's contracts (hotel 441 a night including VAT, transfer 55 + VAT per person, Burj Khalifa 159 + VAT per person). |
| Upgrades / Alternates / Edit | Saved. The edit shows in Audit History with the old and new values. |
| Bundle | Created with visa + transfer. No day or nights, which is right for an add-on. It is offered under Add Package on reservations and quotes. |
| Documents | Itinerary, vouchers, LPOs and confirmation for 000830 render. The LPO shows the meal plan (Bed & breakfast) correctly here. |

## Bugs raised (6): KAN-398 … KAN-403

| Key | Priority | Bug |
|---|---|---|
| KAN-398 | Medium | The package is set to "package total only", but the Booking confirmation prints the price of every service. |
| KAN-399 | Medium | Package in a quote for 3 adults gives 2 rooms (Double + Single) instead of 1 Triple: cost +AED 900, margin 37% → 14%. |
| KAN-400 | Low | 2 adults + 1 child show as "1 × Triple" on the voucher and confirmation, but the LPO tells the hotel "Occupancy Double". |
| KAN-401 | Low | Upgrades and Alternates changes are not in Audit History. |
| KAN-402 | Low | Transfer upgrades for a DXB seat-in-coach include AUH-airport and Dubai→Abu Dhabi transfers. |
| KAN-403 | Low | The reservation Itinerary grid squeezes Product / Room and Meal to 2 letters at 1500 px. |

**Seen again, already in Jira (not raised):**
- KAN-301 (Reopened): package names are still cut at 1366 px. At 1920 px they now fit.
- KAN-273 (Reopened): Audit History shows "Cancellation rules: PackageCancellationRule, PackageCancellationRule…" instead of the rules.

## Missing for a real user (not raised in Jira, as you asked)

These fields are needed to set up and sell packages properly but don't exist on the screens:

1. **Child price.** A Static package has one price per person, so the 8-year-old in 000830 paid the full adult AED 1,450. There is no child price (with or without a bed) and no infant price.
2. **Single / triple prices.** There is no single supplement or price per occupancy. One "per person" price can't cover a single traveller or a third person in the room.
3. **Seasonal prices within the validity.** There is one price for the whole period, with no price bands such as Eid or Dubai Shopping Festival dates.
4. **Blackout / stop-sale dates** inside the validity.
5. **Departure days.** There is no way to sell a package only on certain weekdays or fixed departure dates.
6. **Sale period.** There is no "can be booked from / until", separate from the travel dates; only "book before (days)".
7. **Markets / nationalities / agent groups** that may buy the package.
8. **Rooms and occupancy on the package hotel.** Only nights, meal plan and minimum stars can be set, not room type, number of rooms or sharing basis. This is why the system decides the rooming itself (KAN-399, KAN-400).
9. **Child ages when booking.** Add Reservation (Room Wise / Pax Wise) and the quote configuration take only a child count. The tours were priced at child rates without anyone entering an age.
10. **Package shown on the booking.** Nothing on reservation 000830 or its documents says it came from package 104. The package's inclusions, exclusions, cancellation rules and terms are not printed on the itinerary or confirmation.
11. **Deposit / payment terms** per package.
12. **Package code**, a short reference for sales staff and agents.
13. **VAT setting on a Static price.** Nothing says whether AED 1,450 includes VAT.

## Not covered
- The agent portal view. Agent Sahil Chauhan has no package product type; this was checked on 19 Dec with bugs PB2B-72..79, which are still open.
- The Dynamic type (checked 17 Dec).
- AI-generated packages ("coming soon").
- Image upload (checked 16 Dec).

Files: `bugs-23dec.json`, `jira-map.json`, `records.json`, `shots/`. Scripts: `scripts/package-validation/`.
