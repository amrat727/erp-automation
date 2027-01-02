# Retest of the Ready for Testing tickets, 2 Jan 2027

196 tickets, tested on the DMC company like a real user (ERP + agent portal): 182 fixed, 8 not fixed, 5 not checkable, 1 waits for the owner.

Jira: 30 new bugs are raised. The 196 tickets were updated on 2 Jan 2027 after the user's OK and read back (0 wrong): 182 Complete, 6 KAN Reopened (Sahil), 2 PB2B stay Ready for Testing with a comment (Sahil), 6 comment only.

## Not fixed

| Ticket | What is still wrong |
|---|---|
| KAN-548 | Quote set to Accepted: the progress bar stays on Published. |
| KAN-580 | Reservations list: the Arrival and Departure sort tooltip still says A-Z instead of oldest / newest first. |
| KAN-590 | Tours added from Product Search under a contract with 5% VAT are saved with tax 0. |
| KAN-636 | The four Operations rights can now be given, but Administrator has none of them (owner answer 131). Using a right as another user was not checked. |
| KAN-650 | New portal quotes are counted; the four old quotes named in the ticket still count as back-office. |
| KAN-677 | Feedback dashboard still says '1 answers'. |
| PB2B-89 | An infant is shown and sent as a second child ('2 adults, 2 children'). |
| PB2B-141 | The overall rating is still asked twice (owner answer 49: only one). |

## Not checkable

- KAN-533, 534, 535, 536: need a login as the "Group view" user with Show Sell / Show Cost switched off.
- PB2B-25: flights are not tested for now (owner).

## Waits for the owner

- PB2B-87: "Stay 3 Pay 2" + 10% gives AED 170 for a Non-cumulative pair; the owner answered 180. Does 180 hold for Non-cumulative too?

## Fixed, with a limit

- PB2B-126: a Stop sale before payment ends in On Request, as it should. The path where nothing can be booked and the credit comes back was not seen. The old held credit of AED 1,796.55 still has to be released by hand.
- PB2B-110: not retested today; based on the 28 Dec result and owner answer 74.
- KAN-407: Company > Payment Settings was not checked.
- KAN-644 (portal line) and KAN-634 (new greeting in the mail): these parts were not checked.

## Fixed

KAN-290, KAN-339, KAN-342, KAN-403, KAN-407, KAN-464, KAN-471, KAN-513, KAN-531, KAN-532, KAN-537, KAN-538, KAN-539, KAN-540, KAN-543, KAN-544, KAN-545, KAN-546, KAN-547, KAN-549, KAN-551, KAN-552, KAN-553, KAN-554, KAN-556, KAN-558, KAN-574, KAN-575, KAN-576, KAN-577, KAN-578, KAN-579, KAN-581, KAN-582, KAN-583, KAN-584, KAN-585, KAN-586, KAN-587, KAN-588, KAN-589, KAN-591, KAN-592, KAN-593, KAN-594, KAN-595, KAN-596, KAN-597, KAN-598, KAN-599, KAN-600, KAN-601, KAN-602, KAN-603, KAN-604, KAN-605, KAN-606, KAN-607, KAN-608, KAN-609, KAN-610, KAN-611, KAN-612, KAN-613, KAN-614, KAN-615, KAN-616, KAN-617, KAN-618, KAN-619, KAN-620, KAN-621, KAN-622, KAN-623, KAN-624, KAN-625, KAN-626, KAN-627, KAN-628, KAN-629, KAN-630, KAN-631, KAN-632, KAN-633, KAN-634, KAN-635, KAN-637, KAN-638, KAN-639, KAN-640, KAN-641, KAN-642, KAN-643, KAN-644, KAN-645, KAN-646, KAN-647, KAN-648, KAN-649, KAN-651, KAN-652, KAN-653, KAN-654, KAN-655, KAN-656, KAN-657, KAN-658, KAN-659, KAN-660, KAN-661, KAN-662, KAN-663, KAN-664, KAN-665, KAN-666, KAN-667, KAN-668, KAN-669, KAN-670, KAN-671, KAN-672, KAN-673, KAN-674, KAN-675, KAN-676, KAN-678, KAN-679, KAN-680, KAN-681, KAN-682, KAN-683, KAN-684, KAN-685, KAN-686, KAN-687, KAN-688, KAN-689, KAN-690, KAN-691, KAN-692, KAN-693, KAN-694, KAN-695, KAN-696, KAN-697, KAN-698, KAN-699, KAN-700, KAN-701, KAN-702, KAN-703, KAN-704, KAN-705, KAN-706, KAN-707, KAN-708, KAN-709, KAN-710, KAN-711, KAN-712, PB2B-23, PB2B-45, PB2B-80, PB2B-96, PB2B-100, PB2B-110, PB2B-125, PB2B-126, PB2B-127, PB2B-128, PB2B-129, PB2B-130, PB2B-132, PB2B-133, PB2B-134, PB2B-135, PB2B-136, PB2B-137, PB2B-138, PB2B-139, PB2B-140, PB2B-142

## New bugs

| Ticket | Priority | Bug |
|---|---|---|
| KAN-713 | Low | Run-sheet > Print with all columns switched on: the last two columns are missing and words are broken in the middle |
| KAN-714 | Low | Equipment > Return: the line under the title is bigger than the title itself ('With Joseph Mwangi since ...') |
| KAN-715 | Medium | Dashboard > Resources: 'To assign' doesn't follow the time of day (owner's answer 31) |
| KAN-716 | Medium | Reservation Upload: no warning when a file uses an old Group key with changed content (owner's answer 36) |
| KAN-717 | Medium | Reservation Upload: a Group key used for one agent can't be used for another agent (owner's answer 35: count per agent) |
| KAN-718 | Low | Workspace tabs: after 'Stay' the tab strip shows the other tab as open, and closing the unsaved screen's tab then no longer asks |
| KAN-719 | Low | Reservation Upload: no warning for travel dates in the past (owner's answer 37) |
| KAN-720 | Medium | Reservation Upload: the Group key of a cancelled booking stays used (owner's answer 38) |
| KAN-721 | Low | Allowance Sheets > Build Sheet closes without asking and loses what was typed (Esc, X, Cancel, click outside) |
| KAN-722 | Low | Add City / Add Vehicle Category: the first click on Cancel does nothing, because 'Name is required' appears and moves the button away |
| KAN-723 | Low | After 'Discard changes? > Discard' the whole page stays hidden from screen readers |
| KAN-724 | Low | Success messages are still worded differently on some Operations screens: 'Operations settings saved.', 'Resources saved', 'Field configuration saved', 'Asset deactivated' |
| KAN-725 | Medium | Group quote > Pricing > Edit Markup lists the services of all options without the option name and adds the options up (Total sell AED 28,274.03) |
| KAN-726 | Low | Allowance Rates: the small type icons in the column headers don't fit the columns - a calendar on Applies to, a text sign on Effective, a # on Code |
| KAN-727 | High | Quote > Add Product: when the transfer details are refused (wrong pick-up date), the line is saved anyway but still shown as 'New' - saving again adds the transfer twice (AED 756.00 instead of 378.00) |
| KAN-728 | Medium | Quote > Re-price All changes a Product Search line from USD to AED and reports it as 're-priced 288.20 > 1,058.40' without currency, although the price is the same |
| KAN-729 | Medium | Quote Preview (customer web proposal): a package set to 'package total only' shows the price of each product and not the package name (AED 165.73 + 494.27 instead of one line AED 660.00) |
| KAN-730 | High | Agent invoice document prints services that are not on the invoice: INV-2027-00001 is posted for USD 764.87, the printed invoice says Total and Net payable USD 1,017.33 (three Pending services included) |
| KAN-731 | Medium | Dashboard > Allotments: Utilisation still counts rooms already released to the hotel - 1,620 of the 3,987 room-nights can't be sold any more |
| KAN-732 | Medium | Dashboard: 'Travellers arriving' counts Pending and On Request bookings - it should count confirmed ones only |
| KAN-733 | Medium | Dashboard: a quote that was booked and later cancelled no longer counts as converted, and two tabs disagree - Sales 'Quote conversion 8%, 3 of 39', Quotations 'Booking rate 15.4%, 6 of 39' |
| KAN-734 | Medium | Dashboard: the chosen period is lost when you open another tab or reload the page |
| KAN-735 | Low | Enquiries Audit History: an enquiry from the agent portal says 'Source B2B' - the screen calls it 'Agent portal' |
| KAN-736 | Low | Scheduler: saving a rule that is switched off says 'Rule saved - it applies from the next run' although it sends nothing |
| KAN-737 | Low | Feedback screen: the search does not look in the written answers - 'earlier pick-up' finds nothing although a traveller of 000452 wrote it |
| KAN-738 | Medium | Scheduler: a second rule with the same content under another name is saved without a warning - a customer could get the same e-mail twice |
| KAN-739 | Low | Receivables Audit History: a refund entry shows the reservation name (Rahman couple - Dubai City Tour, 21 Jan 2027) instead of the booking number 000847 |
| PB2B-143 | Low | Chauffeur hire of 2 days shows '1 night' under Travel on the checkout, payment step and booking page |
| PB2B-144 | Medium | Agent portal checkout: a package with 'Full Day Car with Driver' is treated as Self Drive - the lead traveller must give a driving licence number, country and expiry, and a drop-off date |
| PB2B-145 | Medium | Agent portal: a past booking that is still Pending, even without any service, can be rated - 'Rate your trip' is offered |
