# Reservation module v1.0.2: re-validation (29–30 Dec 2026)

**Scope:** The reservation screens changed in v1.0.2. They were tested on DMC as a real reservations user would use them (ERP screens, user Amrat), from a brand-new booking through to its documents. The scope came from the screens themselves, not from Jira.

**Record:** reservation **000894**, "Mr Rohan Desai - Dubai family break, 12-16 Mar 2027"
- Agent: Arabian Gulf Holidays LLC (AG-00807)
- Booking: AED, Private, Pax Wise
- Party: 2 adults + 1 child aged 8
- Client reference: AGH-DESAI-0312

## What changed in v1.0.2 (seen on screen)

- **Reservations list:**
  - New Amendments button with a count.
  - "Columns · 3 hidden" by default (Departure, Type, Currency).
  - Share-in-chat icon on each row, and a storefront icon ("Booked in Agent portal").
  - Quick filters: Arriving Today, Arriving in 7 Days, Travelling Now, Closed, Storefront.
- **Add Reservation form:**
  - New Itinerary choice: Build Now / From a Quote / From a Package ("Client default" and "AI-built" are marked Coming soon).
  - Remarks is now "Note to agent".
  - Pax Range was removed; Pax Wise is the default.
  - Currency and Exchange type are prefilled from the agent.
- **Booking screen:**
  - New header cards (Status / Products / Agent / Total) and a new Summary.
  - Itinerary grid with City and Partner columns, plus buttons on each line: details, voucher, status, copy, product detail, remove.
  - Remove and Move-day are locked on confirmed lines.
  - Travellers cards, Pricing cards, and an Accounting tab split into Agent / Suppliers / Transactions.

## Flow done

| Step | Result |
|---|---|
| Add Reservation (Build Now, realistic data, tooltips read) | 000894 created |
| Hotel from Product Search | Line 669, Bastakiya Courtyard Room, Room Only, AED 1,764 (contract 217, Early Bird promo 51), confirmed BCH-71904 |
| Activity from Product Search | Line 692, Al Wasl Evening Desert Safari, 14 Mar, AED 415, confirmed AWD-30318 |
| Grid line (Add Product) | Not possible: "Nothing matches" for every type (KAN-575) |
| Travellers | 3 added (559–561); booking went Pending → Confirmed by itself |
| Change Room Only → Breakfast | No way to change a confirmed line. Instead: added line 709 (Courtyard Room BB, AED 2,394, +630), confirmed BCH-71933, then cancelled 669 at no charge (free until 18 Feb 2027) |
| Booking total | AED 2,179 → **AED 2,809**; margin 0 (the Price Rules list is empty) |
| Agent invoice | **INV-2026-00045**, 30 Dec 2026, due 29 Jan 2027: net 2,695 + VAT 114 = **2,809** (matches the booking) |
| Documents | Booking confirmation, Itinerary, vouchers per line, LPO per line, Agent invoice viewed (nothing e-mailed) |
| Audit History | 13 → 22 readable entries, every step logged |
| Read-only checks | Tooltips, status menus, list search / filters / sort / paging / columns at 1366 and 1920, Edit form, old booking 000828 |

## Old Jira bugs that are now fixed

- **KAN-391:** cancelled bookings no longer appear in the operational filters.
- **KAN-394:** the invoice due date is prefilled at 30 days.
- **KAN-390:** the LPO shows "Bed & breakfast".
- **KAN-393:** the hotel voucher shows rooms, meal plan, and check-in and check-out times.
- **KAN-345:** the safari voucher names its provider (but still has no address or phone; part of KAN-595).

## Bugs raised: 22 (epic KAN-14, assigned to Sahil)

| Key | Priority | Bug |
|---|---|---|
| KAN-586 | High | Agent invoice and Booking confirmation say Total / Net payable **AED 4,573** (the cancelled line is included, and so is the amount in words) for an invoice of AED 2,809 |
| KAN-590 | High | Activity added from Product Search is saved without its contract: no LPO is possible and the invoice line gets no VAT |
| KAN-575 | High | Grid line "Add Product": the Product list always says "Nothing matches" |
| KAN-574 | Medium | Product Search drops the child (hotel and activity open as 2 adults) |
| KAN-577 | Medium | Locked confirmed line still lets you type in Cost and Sell |
| KAN-578 | Medium | Storefront filter shows 0, although 84 rows have the "Booked in Agent portal" icon |
| KAN-579 | Medium | List at 1366 px with all columns: Currency and Share are off-screen with no scrollbar; names cut with no tooltip (KAN-397 seen again) |
| KAN-587 | Medium | Agent invoice document has no due date |
| KAN-588 | Medium | Booking confirmation and Itinerary don't show the meal plan; the itinerary lists the cancelled hotel |
| KAN-589 | Medium | LPO of a cancelled line still says "New Hotel booking / Confirmed" |
| KAN-576 | Low | "Reservation for" field has the placeholder "Actual Name" |
| KAN-580 | Low | Type sort reversed; Currency Z–A wrong; date columns say "A–Z" |
| KAN-581 | Low | Re-price All is enabled when every line is confirmed |
| KAN-582 | Low | Button is named Amendments or Amendment Requests depending on width; its count doesn't match the page |
| KAN-583 | Low | Missing (i) tooltips: fields, tabs, quick filters, Share icons |
| KAN-584 | Low | Header title breaks inside the date |
| KAN-585 | Low | Paging offers "473" instead of "All"; no first or last page |
| KAN-591 | Low | Hotel LPO has no guest names or child age, repeats the hotel name as room type, and gives no "replaces" note |
| KAN-592 | Low | Audit: the two hotel lines get the same title, "BB" code shown, extra tax entry on every new line |
| KAN-593 | Low | Header still counts the cancelled hotel; the cancelled row is not struck through |
| KAN-594 | Low | Cancel dialog and Product detail show different policy dates |
| KAN-595 | Low | Invoice lines name only the product, no "posted" message, Suppliers tab has no supplier name, safari voucher has no contact details |

## Questions for the owner (not raised)

1. A **Confirmed** booking's status menu still offers Pending, On Request and Held. Should it be allowed to go back?
2. The hotel line's status menu offers **Ticketed** and **Failed**. Are those meant for flights only?
3. On a confirmed, invoiced booking, **Agent, Currency, Travel dates and pax** are all editable (000894, 000828). Should they be locked?
4. **Meal-plan or room change on a confirmed line:** the only route is to add a new line and cancel the old one. Is that the intended amendment, or should it be one change?
5. Should a **cancelled service** appear on the customer Itinerary?
6. Should **tours and activities** carry 5% VAT? (Today it depends on the contract; see KAN-590.)
7. **Closed** filter shows only 2 bookings, while 16 have already departed. 4 of those are still Pending: 000911, 000898, 000818, 000653. What does Closed mean?
8. Old bookings (e.g. 000828) still require **Pax range**, which the new form dropped. Should they?
9. Should the Add Reservation form ask for the **child's age**?
10. **Workspace tabs** sync between logins of the same user and can switch the record on another screen mid-work. Is that intended?

## Missing fields (for the user, not Jira)

- **Reservations list:** no client-reference search (the top bar search can do it) and no Total amount column.
- **Cancel-line dialog:** no cancellation reason field.

## Not done

- **Agent portal view of 000894:** there's no saved portal login for Arabian Gulf Holidays (passwords are never typed).
- **"Service-wise" layout for all vouchers at once:** the layout list timed out. Each line's voucher rendered fine.

## Files

- **Scripts:** `scripts/reservation-validation/p9`–`p16*`; bugs raised with `scripts/jira/raise-reservation-bugs.mjs`.
- **Bug plan:** `bugs-29dec.json`. Jira keys: `jira-map.json`.
- **Screenshots:** `shots/` (N1 = new booking, A = changes / invoice / documents, B = read-only checks).
