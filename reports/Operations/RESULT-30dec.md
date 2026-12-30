# Result of the pending testing run, 29-30 December 2026

Tested as a real user on DMC (ERP and agent portal), version 1.0.2.

## Result in short

| Area | Checks | Passed | Failed | Still open |
|---|---|---|---|---|
| Operations (cases that were open) | 177 | 123 | 25 | 29 |
| Quotes and group quotes | 68 | 39 | 29 | 0 |
| Dashboard (all tabs) | 78 | 50 | 26 | 2 |
| Feedback | 35 | 27 | 7 | 1 |
| Scheduler | 15 | 8 | 6 | 1 |
| Agent portal booking tests | 34 | 30 | 3 | 1 |
| **Total** | **407** | **277** | **96** | **34** |

With the cases of 23 December, all 248 Operations test cases have a result: 175 passed, 44 failed, 29 still open.
The list per case is in Operations-Solution-Test-Cases.xlsx.

**128 bugs are in Jira**, all assigned to Sahil: 23 High, 55 Medium, 50 Low.

## What to fix first (High)

**Operations**
- KAN-609: Reservation Upload books the wrong agent without a warning when two agents have the same name
- KAN-610: Uploaded hotel line without allotment is not marked Overbooked on the booking - only Audit History knows it
- KAN-633: Run-sheet: after a service gets a new start time, Notify marks the driver as Notified but his job and duty sheet still show the old time
- KAN-636: Restriction Group screen does not offer the four Operations rights (Override Assignment Checks, Approve Allowance Sheets, Post Allowances to Accounts, Reopen Closed Files), so nobody can be given them

**Reservation**
- KAN-643: Reservation > Pricing: price breakdown of a contracted service mixes AED and USD - booking in USD shows Cost 81.69, Markup 218.31, Sell 300.00
- KAN-645: Reservation Itinerary > Add Product: when only some travellers are named, a new line is added and priced for the named ones only - 1 adult instead of 6

**Quotes**
- KAN-622: Quote line discount does not lower the VAT - with a 100% discount the customer still pays $ 22.46 VAT
- KAN-623: Quote > Pricing > Edit Prices: the Discount, Markup and Commission value boxes lose the decimal point - 1.5% becomes 15%, 10.5% markup becomes 105%
- KAN-624: Quote > Re-price All skips every line added with Product Search - 'No contracted lines to re-price' although Pricing shows their contract
- KAN-625: Quote > Re-price All silently removes the user's own markup and discount from the line
- KAN-649: Quote saved from the agent portal (Trip Builder) has no supplier and no contract in the ERP - Partner shows '-', and the ERP source says 'Build Now'
- KAN-694: Quote with a package set to 'package total only' and 'suppliers hidden': the printed quotation shows each product's price and supplier
- KAN-699: Group quote: changing the pax of one configuration (or removing it) adds its services to all other options - Option 1 jumps from AED 5,502.00 to 14,773.50, also on the customer document
- KAN-705: Group quote: two options with the same number of pax (for example two hotels for the same group) each get the services of both - AED 20,397.30 shown instead of 10,198.65
- KAN-706: Group quote > Accepted / Convert to Reservation never asks which option the client chose - the new reservation is prefilled with 10 + 22 + 30 = 62 guests

**Agent portal (B2B)**
- PB2B-133: Agent portal shows AED 360.02 less available credit than Limit minus Used, and refuses a credit-line payment the ERP limit allows (agent 761)
- PB2B-142: Customer travel proposal does not name the hotel - only 'Courtyard Room, Hotel, 14 May'; nights, rooms and meal plan are missing and the services are not in date order

**Dashboard**
- KAN-647: Dashboard > Quotations: 'Won value' still counts cancelled quotes - AED 24,197.40 shown, 14,266.08 really won
- KAN-653: Dashboard > Allotments: 'Occupancy, day by day' shows the first room's figures for every room of the same allotment - Royal Majlis Suite 11 Jan reads '0 of 10 sold', really 1 of 2
- KAN-654: Cancelled bookings keep their allotment room: 000916 (cancelled 30 Dec) still holds the only Heritage Suite on 4 and 5 Feb 2027, so it can't be sold - 4 of 13 'Active holds' are cancelled bookings
- KAN-660: Dashboard: 'Confirmed reservations' also counts Pending and On Request bookings - 70 shown, 43 are really confirmed
- KAN-661: Dashboard highlights rank by cancelled bookings: 'United Arab Emirates is your biggest market - 35.7%' while India has 52.9%, and 'Gulf Horizon Tours booked the most - 224' although all 224 are cancelled
- KAN-662: Dashboard 'Services booked' leaves out every service that has not taken place yet - 25 shown, 149 booked

## Still open, and why

| What | Why it is open |
|---|---|
| Closing, reopening and approving allowance sheets | The rights can't be given to anyone (KAN-636) |
| Staff advances and payments | Needs the owner's answer to question 7 |
| View-only checks | The owner signs in with the "Group" login |
| Sending again after a failed message | No failed message on a booking we may use; the last e-mail channel can't be switched off |
| Notify on the three departures (000944, 000945, 000946) | The supplier addresses are real mailboxes |
| Real Scheduler e-mail and feedback request e-mail | Needs the owner's OK (questions 52 and 57) |
| Expired vehicle insurance, changed assignment rule | To check on 31 December |
| Stop sale on the Allotments tab; number of searches | No stop sale in the next 30 days; the ERP has no list of single searches |
| Hotel check-in from the supplier portal (000891) | Possible from 2 January 2027 |

## Look-to-book

Opened ten times with nothing else running: the first time worked, the next nine showed "Agent portal searches can't be shown right now". Raised as KAN-712.

## What is left on DMC

- **Waiting for the owner's OK to cancel:** 000944, 000945 and 000946 (Pending, teams removed).
- **Kept for later checks:** 000895, 000896, 000897, 000898, 000899, 000900-000903, 000905, 000906, 000909, 000911, 000928, 000936.
- **Closed and can't be opened again yet:** 000825 and 000910 (right missing, KAN-636).
- **Allowance sheets:** AS-000008 and AS-000010 are drafts and wait for approval.
- **Ratings that can't be removed:** one on 000824, two on 000452.
- Our quotes are cancelled, our rules, rates, types and questions are switched off, and the two Scheduler rules are deleted.
- Operations Settings are as before: e-mail on, WhatsApp off, SMS off, lead traveller's mobile off.

## All other bugs

### Medium

**Operations**
- KAN-598: Operations > Run-sheet: footer counts cancelled and closed services and their travellers in the totals
- KAN-599: Operations > Run-sheet > Print: Lead traveller and Pickup columns are missing on the paper
- KAN-606: Equipment: Return and Issue still save when the date is marked wrong in red - the typed date is dropped and the current time is saved, no message
- KAN-611: Reservation Upload refuses a sold-out contract line: asks for a sell price although the contract code is given
- KAN-612: Uploaded hotel priced from a contract has empty Type and City on the reservation
- KAN-613: Bulk Service Update loses unsaved changes without a warning when you open another screen
- KAN-614: Reservation Upload gives no warning for a service outside the travel dates
- KAN-617: Resource Mapping > Teams has no Audit History: adding, changing or switching off a team is recorded nowhere
- KAN-618: Personnel > Duty sheet: Print works although the To date is refused - the PDF then holds only the first day
- KAN-619: Run-sheet > Assign > Add a team: a switched-off member is left out without a word
- KAN-632: Run-sheet > Assign: a service without start time gets an invented 09:00 job time
- KAN-642: Add Rule, Add Rate and the other Add dialogs lose typed data without asking: Esc, Cancel, X or one click outside closes them at once (the Assign panel does ask "Discard changes?")
- KAN-644: Bulk Reprice changes cost and sell but the price breakdown on the Pricing tab keeps the old contract rate
- KAN-646: Run-sheet > Assign: a new row counts only the named travellers (1) although the service has 2 adults; every portal booking with only the lead named gets the warning
- KAN-667: Resource Types: changes made in Configure Fields do not appear in Audit History

**Reservation**
- KAN-631: Reservation > Product Search: a tour added with a start time (15:00 / 09:00) is saved with an empty Start time

**Quotes**
- KAN-627: Quote > Edit Markup changes the sell price but leaves the line's % discount and VAT at the old amounts
- KAN-628: Quote History leaves out follow-ups, Save Version and Bring Back
- KAN-651: Quote transfer line: choosing Trip 'Return' keeps the one-way price and offers no return date or time
- KAN-659: Quote > Itinerary > Add Product: changing the hotel dates on a new row keeps the old price - 4 nights show AED 1,344.00 (2 nights), the saved line is 2,604.00
- KAN-690: Quote History leaves out the transfer's flight number, Trip (one way / return) and pick-up date, the Units and the package a line came from
- KAN-692: Quote transfer / car line: the price is for two cars but Units shows 1; setting Units to 2 charges four cars for 4 people (AED 1,785.00 > 3,570.00)
- KAN-693: Printed quotation: hotel line does not say how many rooms (2) or nights, and a transfer's flight number is missing
- KAN-696: Quote Preview often opens with 'This preview has expired' right away - 4 of 9 tries, although the link is valid for 30 minutes
- KAN-697: Quote: a hotel added with Add Product loses its VAT - 'Total taxes & fees AED 0.00' although AED 124.00 VAT is in the price; with Product Search the VAT is kept
- KAN-700: Quote > Versions: Bring Back does not bring back the configurations, so the old offer returns with wrong option totals
- KAN-701: Group quote: Itinerary footer and Versions list add the alternative options up - 'Total Sell AED 28,680.75' for 3 options of 5,502.00, 9,271.50 and 13,907.25
- KAN-702: Quote > Pricing: 'FOC count' (units the supplier gives free) is saved but changes nothing - cost, margin, per person price and document stay the same

**Agent portal (B2B)**
- PB2B-132: B2B booking page and itinerary do not show the start time, pick-up and drop-off of a service - the voucher of the same booking prints them
- PB2B-134: Changed booking cancelled free: booking page, Payments & Summary and Accounts show only the first payment as refunded (AED 1,134.00), the refund of the paid difference (AED 378.00) is missing
- PB2B-135: Quotations: search does not find a quote by its number (239, #239, QT-000239 give 'No quotes match your search')
- PB2B-137: Expired quote looks like a valid one on the portal - no 'Expired' mark, still counted as open, PDF prints as usual
- PB2B-138: Agent portal: a cancelled booking can be rated - 'Rate your trip' opens the full questionnaire for a trip that never took place
- PB2B-139: Agent portal, Work as another agent: a trip rating can be sent in the agent's name although the banner says 'Carts & quotations only', and nothing shows who sent it
- PB2B-140: Rate Your Trip in Arabic: Yes / No, Next, Back, Send and messages stay English, the text stands on the left, and on the agent's form the language can only be changed on step 1

**Dashboard**
- KAN-712: Dashboard > Look-to-book often shows no figures: "The agent portal isn't answering right now (nothing is listening for back-office requests)" - 9 of 10 openings failed
- KAN-648: Dashboard > Quotations: 'Sent to customers' counts booked quotes that were never sent - 11 shown, 0 sent, so Acceptance and Booking rate are always 100%
- KAN-650: Dashboard > Quotations: 'Agents' portal quotations - None created in this period' although agents saved 4 quotes on the portal
- KAN-655: Dashboard > Allotments > Active holds: never shows or opens the reservation - PH261228-5XH76B is booking 000876, but the list shows only the code and a click opens the supplier's allotment
- KAN-656: Dashboard > Enquiries: 'Coming in' counts Lost and Won enquiries as waiting or answered - the chart shows 11 waiting and 7 closed, the tiles 5 and 14
- KAN-658: Dashboard > Enquiries: the numbers open a different list - 'Waiting for a reply 5' opens 4, 'Answered 1' opens 2 (one without a reply), 'Closed 14' opens 7, and a bar ignores its week
- KAN-663: Dashboard > Contracts: 'Approved and live 31 - Active, within validity' includes 9 contracts that have not started yet - 22 are live
- KAN-664: Dashboard 'Services booked': cancellation charges are counted as cancelled services of the kind 'Other' - 15 shown, none is a service
- KAN-665: Dashboard Overview, Sales and Partners: tiles, highlights and View All open the full list instead of the records counted - and 'Contracts ending' opens Suppliers
- KAN-674: Dashboard > Enquiries: the period uses UTC days, not the company's time zone - an enquiry of 30 Dec 02:02 counts on 29 Dec
- KAN-675: Dashboard > Look-to-book: a click on 'Searches with no results' or on a supplier connection throws the user back to the Overview tab
- KAN-676: Dashboard > Feedback: 'Rated 4–5 stars' opens only 5 stars and 'Rated 1–2 stars' only 1 star - the list is empty although each tile counts 1
- KAN-698: Dashboard > Quotations: 'Where they stand' still counts cancelled quotes as Draft or Published - there is no Cancelled group

**Feedback**
- KAN-684: Feedback screen: Audit History says '0 changes - No changes yet' although feedback was received
- KAN-685: Feedback Questions: a question that is switched off can't be corrected - Save says 'The selected Feedback Question is deactivated and can no longer be selected.'
- KAN-686: Feedback Questions: the same group name and the same question can be saved twice

**Scheduler**
- KAN-678: Scheduler shows 'Sent' and counts '79 sent' for mails that are only queued - a mail that can't be delivered also says Sent
- KAN-679: Scheduler accepts impossible rules: '3 days before account created', 'Feedback after travel' 3 days before travel end, and any e-mail template for any purpose
- KAN-680: Scheduler > Sent: the date under the booking number is one day behind for bookings made after midnight, and written as 2026-12-27
- KAN-681: Scheduler Audit History shows internal codes: 'Trigger payment.reminder', 'Anchor due-date', 'Offset days -7', 'Template key portal.credentials', 'Audience staff'

### Low

**Operations**
- KAN-596: Allowance Rates: the message about an overlapping rate stands under the Code field, although the code is fine
- KAN-597: Assignment Rules: a Transfer rule offers product types Hotel, Flight, UAE Tourist Visa, Travel Insurance and the form accepts them - such a rule can never match
- KAN-600: Operations > Run-sheet: after "Search at most 92 days" the old days and totals stay on screen under the new date range
- KAN-601: Operations > Run-sheet on a phone (375 px): long service names are cut to one line and cannot be read in full
- KAN-602: Dashboard > Resources: highlight "21 resources have no working hours" opens the full Assets list, not those resources
- KAN-603: Dashboard > Resources: with a time of day set, jobs outside those hours are still counted ("busiest - 1 service, 0 h")
- KAN-604: Printed duty sheet shows the print time in UTC instead of company time
- KAN-605: Run-sheet Audit History: an updated resource assignment does not say which person or service it is about
- KAN-607: Allowance Sheets Audit History shows internal values: the sheet is 'created' as AS-TEMP-b60843a05ba9, 'Resource type 70', 'Main rate 8', 'Live Turned off'
- KAN-608: Equipment > Return dialog: the red X lies on top of the header text ('... since 30 Dec 2026, 03:03 AM')
- KAN-615: Pickup text over 300 characters is cut silently in Reservation Upload and Bulk Service Update; a wrong start time turns red without a message
- KAN-616: Reservation Upload: wrong or unclear texts ('All 1 reservation are ready.', 'Fix the problems below' when nothing is wrong)
- KAN-620: Deactivate Personnel / Asset: the box 'Still in use' also counts finished records - a returned radio, removed jobs and a discarded allowance sheet
- KAN-621: Resource Mapping > Teams: the third member is hidden behind '...' and hovering shows nothing
- KAN-634: Notify everyone for these dates: the question says everybody is told 'whatever this list shows', but the list filters are applied
- KAN-635: Run-sheet > Messages sent does not say to which address the agent's message went, only 'Agent's email'
- KAN-637: Operations > Run-sheet is wider than the screen at 1366 px: the list scrolls sideways and the Pickup column runs off to the right
- KAN-638: Assignment Rules, Allowance Rates, Allowance Sheets and Vehicle Categories have no Share icon in their rows, unlike Supplier, Countries, Personnel and the other lists
- KAN-639: Operations > Equipment: 'Add Equipment' opens the full Assets list (cars, vans, all types) instead of a form to add equipment
- KAN-640: Allowance Rates list at 1500 px: the end date is cut ('25 Jan 2027 - 31 Jan 2...'), also Name, Code and Applies to, and hovering shows no tooltip
- KAN-641: Resource Dashboard > Hours assigned per week: only 5 colours for 11 resource types - Driver, Photographer and Desert Safari 4x4 have the same blue, so the bars cannot be told apart
- KAN-668: Resource Types > Configure Fields: Display Order accepts and saves a negative number (-5)
- KAN-669: Resource Types: a very big Run-sheet order only says 'Something went wrong - Request failed'
- KAN-670: Resource Types: a name over 150 characters is cut silently and saved in the middle of a word
- KAN-671: Audit History leaves out text in angle brackets from old and new values: 'Luxury Coach <b>VIP</b>' is shown as 'Luxury Coach VIP'
- KAN-672: Deactivate Resource Type: the box says 'Existing records keep working' and offers 'Yes, Deactivate', then the system refuses because the type is in use
- KAN-673: Deactivate Vehicle Category: wrong sentence 'The 1 vehicle that have it keep it.'
- KAN-708: Vehicle Category and Allowance Rate say 'updated', the other screens say 'updated successfully': success messages are not worded the same
- KAN-709: Operations Settings: with Email switched off, the grey Save says 'No changes to save yet' although there is a change - the real reason is that one channel must stay on
- KAN-710: Run-sheet > Audit History: an override entry shows internal numbers - 'Reservation 906', 'Resource assignment 38' - instead of the booking and the service
- KAN-711: Run-sheet > Assign: false warning 'The rows carry 4 travellers; the service has 2.' when driver and guide are on the job without a vehicle

**Quotes**
- KAN-626: Quote > Re-price All takes a Published quote back to Draft even when nothing changed ('0 re-priced · 1 the same')
- KAN-629: Quote History shows amounts without currency or % and in mixed formats ('Sell 532.93', 'Discount value 5.00 → 10', '0.00 → 39.6')
- KAN-630: Quote Versions list shows Total and Margin in USD on an AED quote
- KAN-652: Pick-up time on a quote line only takes 12-hour quarter hours - '14:30' and '2:40' give 'No matches'
- KAN-691: Quote transfer: a pick-up date 4 days before the service date is saved without a message (pick-up 10 May, transfer 14 May 2027)
- KAN-695: Printed quotation: 'Day 4' heading stands alone at the bottom of page 1, its service is on page 2
- KAN-703: Printed group quotation: services are not split by option, the number of rooms is missing and the options run together in the Travellers box
- KAN-704: Quote History does not say which configuration changed - only 'Count 20 -> 22'; adding or removing one option gives 4 entries with 'Group index 3'
- KAN-707: Group quote Summary: the Total card cuts the option prices - 'AED 5,502.00 or AED ...', the 2nd and 3rd price cannot be read, no hover text

**Agent portal (B2B)**
- PB2B-136: Quotations list is not in date order and cannot be sorted; a quote without products shows 'AED' with no figure
- PB2B-141: Rate Your Trip: the overall rating is asked twice - stars without a label on top and the question 'How would you rate your trip overall?' - and 'Pick from 1 to 5 stars.' does not say which stars are missing

**Dashboard**
- KAN-657: Dashboard > Enquiries: reply times are rounded to 0.1 hour - 'Median 0 min' and 'reply 0 min' although the replies took about 1 minute
- KAN-666: Dashboard: texts are cut and cannot be read - contract dates in Drafts and Recently rolled over, 'Activi...', 'Trans...', 'Appr...' in the legends, column Travellers in the Top agents table
- KAN-677: Dashboard: wrong or cut words - 'AgentPortal', 'ReservationUpload', 'vs previous 1 days', '1 answers', '1 happy travellers', 'Waiting…'

**Feedback**
- KAN-687: Feedback Questions: a Choice question accepts the same option twice
- KAN-688: Feedback Questions: a decimal or very large Order only says 'Request failed', and an empty Order is saved as 0 without a word
- KAN-689: Add Question: the Group list offers a switched-off group ('Support & Guest Care (off)') and then refuses it on Save

**Scheduler**
- KAN-682: Scheduler: pressing Save without a change writes an empty 'updated' entry in Audit History
- KAN-683: Scheduler rule form: Days drops a minus sign, turns 2.5 into 3, can't be emptied and shows 05 / 099999; the red message stays after the correction
