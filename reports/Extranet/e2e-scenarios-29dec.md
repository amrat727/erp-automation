# Extranet end-to-end validation - scenarios (29 Dec 2026)

Scope (owner, 29 Dec): "Validate end to end each and everything, with scenarios."
Depth: basic -> advanced -> edge. Everything through the screens as a real user; API only to confirm.

Suppliers used
- **DXB-143 Arabian Oryx Tourism LLC (548)**: tours. Portal login on, all modules and rights on.
- **DXB-142 Bastakiya Courtyard Hotel (547)**: hotel. Portal login still OFF (needs a portal password from the owner).
- **DXB-195 Al Wasl Desert Adventures LLC (602)**: only as "another supplier" that must stay invisible.
- **AUH-001 W Abu Dhabi (398)**: read only, never changed.

Start state 29 Dec: PEXT-1..19 and KAN-323..326 all "Idea" in Jira. The contract / allotment / promotion editors still answer 502.
Marks: **[N]** new, not tested on 20 Dec. **[R]** repeat. **[B]** blocked by PEXT-1/14/15. **[Q]** needs an owner answer.

## 1. Sign-in and session
| # | Level | Scenario | Expected |
|---|---|---|---|
| 1.1 | Basic | Valid codes; wrong password; each field empty [R] | Signs in / one general message / field marked required |
| 1.2 | Basic | Wrong company code DMCX [N] | Same general message as a wrong password |
| 1.3 | Basic | Show / hide password [N] | Text shows, then hides |
| 1.4 | Adv | Supplier code in lower case, with spaces before / after [N] | Works, or a clear message |
| 1.5 | Adv | ERP: portal login off, supplier blocked, password changed, while the portal is open [R] | Session ends each time (PEXT-10, PEXT-12) |
| 1.6 | Adv | Two suppliers signed in, two tabs of one browser [N] | Data never mixes; it is clear which supplier is open |
| 1.7 | Edge | Idle for 2 hours, then click; also halfway through a new invoice [N] | Asked to sign in again; no half page |
| 1.8 | Edge | 10 wrong passwords [R] | Slowed or locked (PEXT-13) |

## 2. Supplier set-up combinations: ERP switches -> portal
| # | Level | Scenario | Expected |
|---|---|---|---|
| 2.1 | Basic | Switch off each of the 6 modules, one at a time [N] | Menu, dashboard tile, quick link, direct URL and API all closed |
| 2.2 | Adv | All 6 modules off [N] | Dashboard and profile still open, no empty boxes or errors |
| 2.3 | Adv | Module off but its add / change right on [N] | Module stays closed; the right gives nothing |
| 2.4 | Adv | Each add / change right off, module on [N] | List visible, no Add button, direct form URL refused |
| 2.5 | Edge | Switch changed while the supplier is on that screen [N] | Next click respects it, no new sign-in needed |
| 2.6 | Edge | Every switch change in ERP Audit History [N] | Who, when, old and new value; password never shown |

## 3. Profile and change requests
| # | Level | Scenario | Expected |
|---|---|---|---|
| 3.1 | Basic | Every profile field against the ERP, tour supplier and hotel [R/N] | Equal (PEXT-2, PEXT-3) |
| 3.2 | Basic | ERP edits phone, address, photo, contact, policies [N] | Portal shows the new value on refresh |
| 3.3 | Adv | Request a change -> ERP Done / Declined -> back in the portal [R] | Right label, note and name on both sides |
| 3.4 | Adv | "Done" clicked but the ERP field not changed [N] [Q3] | Agreed rule |
| 3.5 | Edge | Two open requests on the same field; Arabic, emoji, 5,000 characters; bad phone / email [N/R] | Clear order; text intact; bad values refused (PEXT-8) |
| 3.6 | Edge | Documents: open each file; replace one in the ERP [N] | Right file opens; the new version shows |

## 4. Bookings: from sale to portal
| # | Level | Scenario | Expected |
|---|---|---|---|
| 4.1 | Basic | Tour booked in the ERP; the same tour booked in B2B [N] | Both in Upcoming with the right guest, date, pax, net |
| 4.2 | Basic | Hotel: 1 room, 2 adults, 3 nights [N] | Room, board, nights, net = ERP cost |
| 4.3 | Adv | Hotel: 2 rooms, child 4 (free) and child 8 (charged), extra bed, HB [N] | Every room, the ages, board and extras are readable by the hotel |
| 4.4 | Adv | Booking with a promotion [N] | Net after discount; promotion named (KAN-323) |
| 4.5 | Adv | One reservation with hotel 547 + tour 548 + transfer 602 [N] | Each supplier sees only its own line |
| 4.6 | Adv | Amend dates, pax, room, guest name [N] | Portal shows new values, net and tiles |
| 4.7 | Adv | Cancel free, cancel inside the penalty period [N] | Cancelled; the fee the supplier may invoice is visible [Q2] |
| 4.8 | Adv | On Request -> confirmed / rejected [R] | Awaiting confirmation, then the result (PEXT-11) |
| 4.9 | Edge | Quote not yet confirmed; hold / option [N] | Not shown as a confirmed booking |
| 4.10 | Edge | Same guest, two bookings, same day; long and Arabic names [N] | Easy to tell apart; no broken layout |
| 4.11 | Edge | Check-in today / check-out today / past [R] | In house / Completed by the company's date |
| 4.12 | Edge | Selling price, agent, markup [R] | Never shown, on screen or in the API answer |

## 5. Redemption
| # | Level | Scenario | Expected |
|---|---|---|---|
| 5.1 | Basic | Look up by booking ref, confirmation no., voucher code [R] | Same booking |
| 5.2 | Basic | Redeem today's voucher [R] | Redeemed; ERP reservation and Supplier > Redemptions show time and name |
| 5.3 | Adv | Redeem twice; future; expired yesterday; cancelled [R/N] | Refused, each with its own reason |
| 5.4 | Adv | Booking amended after the voucher was printed [N] | Look-up shows the new date and pax |
| 5.5 | Adv | Redeemed booking then cancelled or amended in the ERP [N] | Refused or a clear warning |
| 5.6 | Edge | Fewer guests arrive than booked [N] [Q4] | Agreed rule |
| 5.7 | Edge | Two desks press Redeem at the same moment [N] | One succeeds, one is refused |
| 5.8 | Edge | Look up another supplier's voucher [R] | Not found, no guest details |

## 6. Invoices: portal -> ERP -> accounts -> payment
| # | Level | Scenario | Expected |
|---|---|---|---|
| 6.1 | Basic | Send an invoice equal to the booking cost, with a PDF [R] | In review in both places; the file opens in the ERP |
| 6.2 | Basic | Required fields, dates, zero, negative, text [R] | Refused with a clear message |
| 6.3 | Adv | ERP: under review -> book [R/N] | Portal Approved + ERP document no.; supplier bill, GL and supplier balance match |
| 6.4 | Adv | ERP pays the bill, part then full [N] | Portal shows part paid / paid with date and amount [Q5] |
| 6.5 | Adv | ERP rejects with a reason; the supplier corrects and sends again [N] | Reason visible; the same number is usable again, or a clear rule |
| 6.6 | Adv | Higher / lower than the cost; 5% VAT; second invoice for one booking [R/N] | Difference and VAT visible to the ERP reviewer (PEXT-7) |
| 6.7 | Adv | Invoice for a cancelled booking (penalty) [N] [Q2] | Agreed rule |
| 6.8 | Edge | Currency different from the contract; no date [R] | Refused (PEXT-16) |
| 6.9 | Edge | Scan of a real PDF, a photo, an empty file [R] | Values come from the file (PEXT-6) |
| 6.10 | Edge | Credit note / one invoice for several bookings [N] [Q6] | Agreed rule |

## 7. Contracts
| # | Level | Scenario | Expected |
|---|---|---|---|
| 7.1 | Basic | ERP contracts Pending / Approved / Rejected / Expired / Inactive [N] | Right tab and status in the portal list; tab counts match |
| 7.2 | Basic | Contract edited in the ERP [N] | List shows the new values |
| 7.3 | Basic | Open a contract and compare all rates and policies [B] | Equal to the ERP |
| 7.4 | Adv | Supplier adds a contract -> ERP approves -> B2B search prices with it [B] | Not sold before approval, right price after |
| 7.5 | Adv | Supplier changes a rate on an approved contract [B] | Old rate sells until approval; existing bookings keep their price |
| 7.6 | Edge | Rejected with a reason -> corrected -> sent again [B] | Full history on both sides |

## 8. Allotments
| # | Level | Scenario | Expected |
|---|---|---|---|
| 8.1 | Basic | Allotment made in the ERP for hotel 547 [N] | Listed with the right rooms, dates, available |
| 8.2 | Adv | Book, amend, cancel on the allotment (ERP and B2B) [N] | Used / available move in the ERP, portal list and dashboard |
| 8.3 | Adv | Release date and stop sale set in the ERP [N] | "Releasing this week" and available are right; B2B stops selling |
| 8.4 | Adv | Supplier adds / lowers / closes dates -> ERP approval -> B2B [B] | Only approved changes reach B2B |
| 8.5 | Edge | Last room booked from ERP and B2B at the same time; excel upload [B] | Never oversold; bad file refused |

## 9. Promotions
| # | Level | Scenario | Expected |
|---|---|---|---|
| 9.1 | Basic | Each promotion type made in the ERP for 547 [N] | Listed with the right type, benefit and status |
| 9.2 | Adv | Pending / rejected / expired / deactivated in the ERP [N] | Right tab; B2B price agrees |
| 9.3 | Adv | Supplier adds a promotion -> ERP approval -> B2B price [B] | Applies only after approval |
| 9.4 | Edge | 0% / 150% / stay 4 pay 4 / stay dates outside the contract [B] | Refused |

## 10. Dashboard
| # | Level | Scenario | Expected |
|---|---|---|---|
| 10.1 | Basic | Every tile and list against the ERP, before and after each flow above [R] | Always equal |
| 10.2 | Adv | Brand-new supplier with nothing (547 on day one) [N] | Friendly empty states, no errors |
| 10.3 | Edge | Month end 31 Dec -> 1 Jan; company time zone [N] | "This month", "This week" and greeting change at the company's midnight |

## 11. ERP side
| # | Level | Scenario | Expected |
|---|---|---|---|
| 11.1 | Basic | Supplier > From the portal: invoices, changes, redemptions [R] | Everything the supplier sent, newest first, right counts |
| 11.2 | Adv | Audit History for every portal action and every ERP answer [N] | Who (supplier user), when, old -> new |
| 11.3 | Adv | ERP user with view-only rights on Supplier [N] | Sees, but can't answer, book or switch anything - on screen and in the API |
| 11.4 | Adv | Mail / notification when an invoice or change arrives, and when it is answered [N] [Q1] | Agreed rule |
| 11.5 | Edge | Two ERP users answer the same request [N] | Second one is told it is already closed |

## 12. Security and general UI
| # | Level | Scenario | Expected |
|---|---|---|---|
| 12.1 | Adv | 547 and 548 open each other's contract, file, voucher, invoice by URL and API [N] | Refused |
| 12.2 | Adv | Rights enforced by the server, not only hidden buttons [B in part] | 403 |
| 12.3 | Basic | Tooltips, titles, spelling, dates, money, 375 px, dark mode on every screen [R] | Correct (PEXT-4, PEXT-5, PEXT-9) |
| 12.4 | Edge | Back button, refresh in a form, double click on Send, slow network [N] | No duplicate, no lost page |
| 12.5 | Adv | Missing fields a hotel or tour desk would need | List for the owner, not Jira |

## Owner questions
- **Q1** Should the supplier get a mail for a new, changed or cancelled booking, and for an invoice answer? Should the ERP team get one when the supplier sends something?
- **Q2** Cancelled with a penalty: should the supplier see the penalty amount and be able to invoice it?
- **Q3** "Done" on a change request: should the ERP value change by itself, or does the ERP user edit it by hand?
- **Q4** Fewer guests arrive than booked: must the desk be able to redeem a part (3 of 4)?
- **Q5** Should the supplier see that an invoice is paid (date, amount), or only Approved?
- **Q6** Can one invoice cover several bookings, and can a supplier send a credit note?
