# Ready-for-Testing validation – 10 Dec 2026 (DMC, build v1.0.2)

Phase 1 = looking only: nothing was saved, booked or changed. Screenshots and PDFs are in the session scratchpad (`shots\`, `docs\`).

## Fixed (16) – proposed: move to Complete
| Issue | What I saw |
|---|---|
| KAN-122 | Package > Add Package: "AI Generated" shows a "Coming soon" chip and does nothing when clicked; "Manual" opens the package form |
| KAN-139 | Financial Periods: for 2028 and 2029 ("No periods for 2028 yet") **Close Year is disabled** |
| KAN-149 | Browser clock at 02:00 Dubai: Add contract shows Valid from / Sell from = 11 Dec 2026 (the UAE date) |
| KAN-179 | Agent, Supplier, Enquiry, Restrictions and Reservation forms end with **Cancel + Save** (Journal "Post Journal" and Documents "Save Draft / Save and Publish" kept on purpose) |
| KAN-186 | All / Active / Inactive filter on Users, Companies, Recurring Journals, Agents; Contracts now in the standard order |
| KAN-189 | Exchange Rates deactivate popup: "This will mark the exchange rate as inactive." + Yes, Deactivate / Cancel |
| KAN-206 | Portal CMS > Documents open as their own screens with a breadcrumb; the breadcrumb follows a rename; "Close All" with 2 open; × with unsaved changes asks "Discard unsaved changes?" |
| KAN-210 | Itinerary shows the right nights: 000451 "12 Jan – 15 Jan · 3N", 000455/000457 "· 4N" |
| KAN-212 | Documents offers 10 types including **LPO (purchase order)** |
| KAN-215 | Agent credit used = open invoices (Corniche 6,877.92; Desert Pearl 10,538.65; Thames 844.53 …) |
| KAN-217 | Activity card: "AED 199.50 – Total for 2 participants – AED 99.75 per person" |
| KAN-219 | Hotel search: child age 30 / 18 refused ("a child's age must be 0 to 17"), 17 and 5 accepted |
| KAN-225 | Product Search: switching AED→USD searches again at once (currency=USD) and prices show in $ (AED 1,323 → $360) |
| KAN-229 | Amount in words: "…sixty-nine UAE dirhams and eighty-six fils only", USD "…US dollars and forty-nine cents only", INR "…rupees and forty paise only" |
| KAN-230 | Statement 000457: "Balance due INR 186,131.40 by 23 Dec 2026." |
| KAN-232 | Itinerary PDF of cancelled 000456: "Hotel – CANCELLED … Cancelled" |

## Fixed with a note (4)
| Issue | Note |
|---|---|
| KAN-184 | Column search added on Feedback, Financial Periods, Recurring Journals, Data Retention, Feedback Questions. **CMS Documents** placeholder is only "Search" (not "Search document"). Tax Detail stays a dropdown (agreed separate ticket). |
| KAN-190 | 600 px dialogs, Flex button 37 px, Exchange Rates rows 43 / header 46 – all OK. Still different: **Contracts rows 51 px** (standard 43). "Save Draft" 33 px – developer moved to its own ticket. |
| KAN-205 | Agent > Access: no "Book" group in Portal menus; Flight + Accommodation and Multi-center sit under Flight and are hidden while the agent has no Flight. B2B portal for agent Sahil Chauhan shows Hotels, Activities, Transfers, Visa, Cruise (his grants) and no Multicentre / Flight + Hotel. **Not checked:** Company › Mapping › Base products (needs a Platform Admin login). |
| KAN-228 | Posted invoices carry the posted number on both PDFs (INV-2026-00001, -00003, -00005). Credit-note number can only be checked after a cancellation of an invoiced booking (Phase 2). |

## Not fixed (1) – proposed: Reopen
| Issue | What is still wrong |
|---|---|
| PB2B-23 | Most labels are Title Case now (menu "Search & Book", "Wallet & Credit", "Add User" title = button). Still lower case: Quotations toggle **"My drafts"** / "From our team", sidebar button **"Keep open"**, page titles **"Wallet & credit"** and **"Quotations from our team"**. (Product owner said "leave for now" on 22 Nov – reopen or keep as a comment?) |

## Close as not a bug (1)
| KAN-213 | Country / Branch columns removed by agreement – close with the comment, as you decided. |

## Partly checked – the rest needs Phase 2 data
| Issue | Checked now | Needs |
|---|---|---|
| KAN-223 | Audit History of 000452 now shows the money: "created transaction … Emirates NBD … 304.5", agent invoice and its lines | a refund / void to see those too |
| KAN-231 | Cancelled 000456 (nothing paid): all PDFs say Balance due AED 0.00 | cancel a booking that had a part payment |
| KAN-199 | Look-to-book loads now (18 searches, 0 bookings) | at least one portal booking to see the ratio |
| PB2B-21 | Bookings list "Booked 8 Dec" = ERP; Wallet has no transactions yet | a portal booking paid from the wallet |
| KAN-221 | Transfer search works but DMC has **no contracted transfer that search can sell** ("0 transfers available") | a Transfer product + approved contract |
| KAN-227 | No existing line has contract cancellation bands (all are staff-entered) | a booking inside a contract's partial-refund window |

## Need Phase 2 (create realistic data)
KAN-73, 204, 208, 214, 216, 218, 220, 222, 224, 226, 233, 234, PB2B-31 (+ the rest of the rows above).

## Need you / an admin
- KAN-166 two-step sign-in: needs your phone's authenticator app and a company setting change.
- KAN-204 pricing access: needs a new user signing in – I can't type passwords, so you'd sign in as that user.
