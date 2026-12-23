# Enquiry module: end-to-end validation result (DMC, 23 Dec 2026)

**Verdict:** the main journey works end to end:

- **Enquiry → client → quote → reservation.** ENQ-000030 became client AG-00831, then QT-000227, then reservation 000827. The enquiry was set to **Won** automatically, and the quote and the reservation are linked back to it.
- **Agent portal → ERP → reply seen in the portal.** ENQ-000036 arrived from the portal, was answered in the ERP, and the agent sees the answer.

Along the way the user hits several walls: the new client can't be quoted or booked until it is fixed by hand, the quote can't be accepted by the client, and e-mails are not sent. There are also two serious problems:

- replies to agent-portal enquiries are e-mailed to the **agent's own client**;
- replies look sent but **never go out**.

**Bugs raised:** 19 in total, KAN-358…373 and PB2B-80…82, all assigned to Sahil.

All checks were done as a real user through the ERP screens and the B2B portal (agent Sahil Chauhan). The API was used only to confirm what a screen showed. Customer e-mails end in `@example.invalid`, so no real mail could go out.

## Journeys

| # | What was done on the screens | Result |
|---|---|---|
| E1 | **Phone enquiry, direct customer.** ENQ-000030 Rohan Mehta, honeymoon in Dubai 10–14 Feb 2027, 2 adults, Hotel + Activity, AED 9,000, High priority. Assigned, follow-up 24 Dec, internal note, customer reply, PDF attached. Then: Create Client (AG-00831) → Create Quote (QT-000227: Bastakiya Courtyard Hotel 4 nights, morning desert safari, Marina dhow cruise dinner) → Publish → quote Accepted → Create Reservation | ✅ Reservation **000827** (Pending, 10–14 Feb, 2 adults, services copied from the quote). Enquiry **Won** automatically, quote at the Booked stage. ❌ The enquiry stayed In progress after the quote was published (KAN-364). The client had no product access and was On hold (KAN-362). The message pointed to a status that doesn't exist (KAN-368). |
| E2 | **E-mail enquiry, from an agent.** ENQ-000031 Blue Lagoon Travels, group of 6, Dubai + Abu Dhabi, 3–8 Mar 2027. Create Quote (QT-000228) → Quoted → Lost → reopened | ✅ Agent filled in. "Mark as Lost" stays disabled until a reason is typed. The reason is shown. Reopen works. |
| E3 | **Walk-in.** ENQ-000032 Khalid Al Mansoori, 2 adults + 2 children, Abu Dhabi, Urgent; assigned and follow-up set in the form. Note → Closed | ✅ Saved and closed. ❌ No child ages (KAN-363). |
| E4 | **Agent portal.** "Send an enquiry" as agent Sahil Chauhan → ENQ-000036 Vikram Rao, 20–24 Mar 2027. ERP: assign, reply, add a subject. Portal: My Enquiries | ✅ Arrives as "Agent portal" with the agent. The reply shows in the portal ("1 answered"). ❌ The reply e-mail is addressed to the agent's client (KAN-358). No subject, product in lower case (PB2B-81). No child ages or infants (PB2B-80). The agent can't answer back (PB2B-82). |
| E5 | **Storefront / public form** | ⏸ Can't be tested: the B2C storefront is switched off for DMC. Not switched on: it's a company setting. |
| — | **Wrong input on Add Enquiry** | ✅ Refused with clear messages: empty name/subject, bad e-mail, budget with no currency, 0 travellers, negative budget, phone in words. ❌ Accepted: travel-to before travel-from (end date silently dropped, KAN-360), dates in the past (KAN-366), 3 infants with 1 adult (KAN-367). |
| — | **Won enquiry changed back to New** | ❌ No warning. It looks saved, then silently returns to Won (KAN-361). |

## Checks on the screens

| Check | Result |
|---|---|
| Tab counts (Open 4, New 2, In progress 2, Quoted 0, Won 1, Lost 4, Closed 4, All 13) vs data | ✅ All match. Each tab lists exactly the right enquiries. |
| Agent filter (Blue Lagoon) | ✅ 1 row, and the tab counts follow the filter |
| Column search (hover a header): customer "Rohan", ref "31", e-mail "example.invalid" | ✅ Right rows |
| Audit History | ✅ Lists create, update, reply and note changes (66 changes) |
| Dashboard > Enquiries (13 received, 2 waiting, 2 answered, 9 closed, sources 2/9/1/1, waiting list) | ✅ Matches the data. ❌ Product combinations split into separate types; "Answered" counts an enquiry nobody replied to (KAN-373) |
| Layout at 1366 / 1500 / 1920 px | ❌ Ref "ENQ-…", Received and Follow-up cut off (KAN-365) |
| Follow-up on finished enquiries | ❌ Still shown on Won and Closed (KAN-372) |
| Quote e-mail / Send to Customer | ❌ Recipient not filled in (KAN-370). Hotel search nationality not filled in (KAN-371). |

## Bugs raised

| Key | Priority | Bug |
|---|---|---|
| KAN-358 | High | Reply to an agent-portal enquiry is e-mailed to the agent's own client |
| KAN-359 | High | Reply looks sent but is never delivered; no error shown |
| KAN-360 | Medium | Travel-to before travel-from: red error, but Save works and the date is dropped |
| KAN-361 | Medium | Won enquiry can be set to New with no warning; silently returns to Won |
| KAN-362 | Medium | Client made from an enquiry has no product access and is On hold, so quote and booking fail |
| KAN-363 | Medium | No child ages on an enquiry |
| KAN-364 | Medium | Enquiry not moved to Quoted when its quote is published |
| KAN-365 | Medium | List: Ref / Received / Follow-up cut off |
| KAN-366 | Low | Past travel dates accepted |
| KAN-367 | Low | 3 infants with 1 adult accepted |
| KAN-368 | Low | Message asks for status "Quote Reserv", which the menu doesn't offer |
| KAN-369 | Low | Create Client doesn't carry the e-mail or phone; channel fixed to B2B |
| KAN-370 | Low | Quote e-mail / Send to Customer recipient empty |
| KAN-371 | Low | Hotel search Guest Nationality not filled from the client |
| KAN-372 | Low | Follow-up shown on Won / Closed enquiries |
| KAN-373 | Low | Dashboard enquiry types split by combination; "Answered" wrong |
| PB2B-80 | Medium | Portal enquiry form: no child ages, no infants |
| PB2B-81 | Low | Portal enquiry: no subject, product in lower case |
| PB2B-82 | Low | My Enquiries: the agent can't reply |

## Setup problems found (not code bugs; for the owner to fix)

1. **Company time zone is "Asia/Dili" (East Timor, GMT+9), not "Asia/Dubai".** This is why every time in the ERP and the portal shows "GMT+9". The two sit next to each other in the list, so it was most likely picked by mistake. It wasn't changed: it's a company setting.
2. **The company mailbox refuses the sign-in.** Microsoft 365 (smtp.office365.com) says "535 5.7.139 Authentication unsuccessful", so no e-mail leaves DMC: enquiry replies, quote e-mails and any other mail. The mailbox password (or app password) needs to be set again.
3. **Send to Customer fails** with "Pilot.Business isn't answering right now, so nothing was sent". The client's own acceptance of a quote (Quote > client confirms services > Convert to Reservation) therefore couldn't be tested. The quote was moved to Accepted by hand instead.

## Questions for the owner (not raised)

- Lost needs a reason but **Closed** doesn't. Is that intended?
- When an enquiry is marked Lost, its quote (QT-000228) stays "Quoted". Should it be cancelled automatically?
- A client made from an enquiry has no markup, so the quote is sold **at cost** (margin AED 0.00). Should new clients get a default markup?

## Records created (kept on DMC, all realistic)

| Record | What |
|---|---|
| ENQ-000030 | Rohan Mehta, honeymoon Dubai, **Won** |
| ENQ-000031 | Blue Lagoon Travels, group of 6, In progress (was Lost, reopened) |
| ENQ-000032 | Khalid Al Mansoori, walk-in, Closed |
| ENQ-000033 / 034 / 035 | Sara Thomas: wrong-input checks the system wrongly accepted, Closed as duplicates |
| ENQ-000036 | Vikram Rao, from the agent portal (agent Sahil Chauhan), In progress |
| AG-00831 | Client Rohan Mehta (Mumbai, AED). Approved; Hotel, Resort, Desert Safari and Dhow Cruise access switched on |
| QT-000227 | Mehta honeymoon: 3 services, Published → Accepted → Booked |
| QT-000228 | Blue Lagoon group: no services, Quoted |
| Reservation 000827 | From ENQ-000030 / QT-000227. Pending: nothing confirmed with a supplier, nothing invoiced |

Existing enquiries ENQ-000024…029 were not touched.

Files: PLAN.md, records.json, bugs-23dec.json, bugs-23dec-b2b.json, jira-map.json, shots/. Scripts are in scripts/enquiry-validation/.
