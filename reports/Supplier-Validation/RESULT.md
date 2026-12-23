# Supplier module: the 5 missing checks (DMC, 23 Dec 2026)

**Scope.** On 23 Dec we agreed to cover only what earlier supplier work had not covered on DMC:
1. Wrong inputs and limits on today's build.
2. Blocking a supplier that is in use. This is done after the Contracts run, because the supplier needs a contract first.
3. The supplier further down the line: documents, supplier invoices, Payables and Statements.
4. Missing fields.
5. Retests.

All checks were done through the ERP screens, with the API used only to confirm.

## Record created

**DXB-195 Al Wasl Desert Adventures LLC** (id 602), a Dubai desert-safari, dhow-cruise and city-tour operator.

| Tab | What was entered |
|---|---|
| Add Supplier | Dubai; AED, 21 days after invoice, 20 % advance due 7 days; Dubai Head Office / Ground Handling; products Desert Safari, Dhow Cruise, City Tour, Dinner Cruise |
| Overview | Legal name Al Wasl Desert Adventures L.L.C., website, e-mail, phone, B2B, address in Al Quoz, landmarks Burj Khalifa and The Dubai Mall, map point, DXB 18 km, city centre 9 km, inclusions, exclusions, internal notes |
| Contacts | Ravi Menon (Reservations Manager, primary), Aisha Al Marri (Accounts), Karim Haddad (Operations); primary and correspondence address |
| Financials | USD added: 14 days before arrival, 30 % advance due 21 days. VAT and default tax could **not** be saved (KAN-443). |
| Content | English description (796 characters) and 2 photos (camp, dhow) |
| Status | On hold → **Approved** |

All e-mails use @example.invalid. No bank account was entered, because account numbers are not typed by Claude.

## 1. Wrong inputs and limits

| Check | Result |
|---|---|
| Empty Add Supplier | ✅ Name, City and Default currency are required |
| Name of spaces only | ✅ Refused |
| Name of 151 characters | ⚠️ The form lets it through and the server refuses it under "Something went wrong" (KAN-446) |
| Payment days -5, 400, 7.5, letters, empty | ✅ All refused (0–365, whole number) |
| Advance 150 %, -10 %, fixed -100 | ✅ Refused |
| Advance due -3 | ✅ Refused |
| Advance due 1000 days | ❌ Accepted (KAN-447) |
| Website without http, bad e-mail, latitude 200, longitude -500, phone over 47 characters | ✅ Blocked on the form |
| Airport distance -5 km | ❌ Saved (KAN-446) |
| Nearest airport (IATA) "DUBAI AIRPORT TERMINAL 3" | ❌ Saved (KAN-446) |
| Legal name of 201 characters | ✅ Typing stops at 200 |
| Contact: empty, bad e-mail | ✅ "Name is required", "Email is required", "Enter a valid email address" |
| Contact with another contact's e-mail in capitals | ✅ "This supplier already has a contact with this email." (PAPI-46 fixed) |
| Removing or changing the default currency | ✅ Both buttons are disabled for AED (the default) |
| VAT + default tax with no brochure fee | ❌ Can't be saved; nothing is shown (KAN-443, **High**) |
| Cost account list | ❌ All 57 accounts, including Share Capital and Sales (KAN-445) |
| Same supplier name twice | Allowed by the owner's rule (16 Nov), so not tested again |

## 3. The supplier further down the line (Bastakiya 547)

| Where | Result |
|---|---|
| Payables > Supplier | ✅ Open invoice PI-2026-00010 is due 22 Jan 2027, which is 30 days after invoice and matches Bastakiya's terms. Advances, payment PAY-2026-00001 and "what settled what" are correct. ❌ The kind shows the code "ReservationMoney" (KAN-448). |
| Enter Supplier Invoice | ❌ The currency isn't taken from the supplier and all 6 currencies are offered. PI-2026-00009 was posted in USD for an AED-only hotel (KAN-444). |
| Supplier Statements | ✅ The supplier can be picked and the statement rows pasted, which is a reconcile tool. Not reconciled (read-only). The currency is not pre-filled. |
| Payables Accrual | ✅ "Nothing to accrue" to 30 Nov; the bookings travel in 2027. |
| Voucher 000833 | ✅ Provider and confirmation number are printed. ❌ Still no hotel address or phone (KAN-415, partly fixed). |
| LPO 000833 | ✅ Hotel, address, confirmation number, dates, room, meal and travellers. ❓ "Booking value USD 411.71" for an AED-only hotel; question for the owner below. |

## 5. Retests

| Ticket | Result |
|---|---|
| PAPI-163 (.jpg upload gives 500) | ✅ Fixed: two JPG photos uploaded |
| PAPI-176 (supplier page slow, ~30 s) | ✅ Looks fixed: 548, 547, 602 and W Abu Dhabi each load in 0.2–0.3 s |
| PAPI-46 (duplicate contact e-mail) | ✅ Fixed |
| KAN-314 (History cuts long text at 512 characters) | ❌ Not fixed: a description change shows the same cut text for old and new |
| KAN-315 (image entry shows "Default currency" and "Supplier content 17") | ❌ Not fixed: shows "Default currency: Yes" and "Supplier content 22" (the file name is now shown) |
| KAN-415 (voucher provider, address, phone) | ⚠️ Partly fixed: the provider is printed; the address and phone are still missing |

**Jira status was not changed;** that waits for your OK.

## Audit History

Every change to DXB-195 is logged: create, the wrong values and their correction, contacts, addresses, currencies, landmarks, sales channel, status, content and images. Issues:
- KAN-314 and KAN-315 above.
- Times show "GMT+9"; this is the known time-zone setting (Asia/Dili).

## Bugs raised (6)

| Jira | Priority | What |
|---|---|---|
| KAN-443 | High | VAT and default tax can't be saved while the brochure fee is off; no message is shown |
| KAN-444 | Medium | Supplier invoice currency is not taken from the supplier; all currencies are offered |
| KAN-445 | Low | Cost account picker lists all 57 accounts |
| KAN-446 | Low | Airport -5 km and free-text IATA are saved; a 151-character name is not stopped on the form |
| KAN-447 | Low | Advance due accepts 1000 days |
| KAN-448 | Low | Payables shows "ReservationMoney" |

## Questions for the owner

1. **LPO currency.** The LPO to Bastakiya says "Booking value USD 411.71" because the booking is in USD, but the hotel is contracted and paid in AED. Should the LPO show the cost in the supplier's currency (AED)?
2. **VAT number format.** The VAT box accepts "ABC-123". Should a UAE TRN be checked as 15 digits? (Q-09 from 16 Nov is still unanswered.)

## Missing fields (not in Jira)

10 fields: reports/Supplier-Validation/Supplier-Missing-Fields-23Dec2026.xlsx.
- Trade and tourism licence with expiry.
- Document expiry dates.
- Insurance.
- 24-hour duty number and WhatsApp.
- Desk hours and cut-off.
- Our account number at the supplier.
- Supplier credit limit.
- Commission %.
- Supplier agreement.
- Preferred flag and rating.

## Still to do

Piece 2, blocking a supplier in use, comes after the Contracts run, using DXB-195 with a contract. Owner's rule: "Blocked = deactivated: no new detail can be saved on a blocked supplier".
