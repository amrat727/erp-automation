# Real-user UX review - 15 Dec 2026 (night)

Scope: every ERP screen (87, from reports/tooltip-map/screens.json) and every B2B page (20), looked at like a real user.
Read-only on DMC: nothing was saved. Signed in as Amrat (ERP, Company Admin) and Sahil Chauhan (B2B agent 761).
The 10 bugs you already gave the developer were skipped.

## What was checked

| Check | How | Result |
|---|---|---|
| Layout at laptop 1366x768 and desktop 1920x1080 (ERP) | Screenshot of all 87 screens, plus an automatic check for cut text, buttons on top of each other, tables wider than the screen, "undefined"/"null" on screen, failed API calls | KAN-279, KAN-280, KAN-282 |
| Layout at phone 390, laptop and desktop (B2B) | Same, 20 pages x 3 sizes | PB2B-58; no broken layout found |
| Empty-list messages | Read on every screen | KAN-278 |
| Edit mode (view until Edit is clicked) | Every Agent and Supplier record tab | KAN-283 (Supplier Content). All other tabs are read-only until Edit |
| Forms by hand | Add Agent: empty Save, spaces only, wrong e-mail, negative days | All blocked correctly, no bug |
| Pages not in the agent's plan | Direct links on B2B | PB2B-58 |
| Hotel journey on B2B | Search Dubai 8-11 Feb 2027, results, filters, rooms, checkout (no booking) | Works. Results in 9 s, sort and star counts correct |
| Lists: search, sort, next page, open row | Script on every list, then every hit checked by hand | KAN-284, KAN-285, KAN-286. Six script hits were wrong (see below) |

## Bugs raised tonight

| Jira | What |
|---|---|
| KAN-278 | Payment, Receipt and Contra Vouchers: empty list says "There are no records in Journals" |
| KAN-279 | At 1366 px, 20 lists are wider than the screen. Status, Total, Active and Actions are hidden on the right; names are cut short |
| KAN-280 | Feedback Questions: up to 10 "<language> missing" tags per row make rows very tall |
| KAN-281 | Tax Detail shows "Range To 99999999" instead of "No limit" |
| KAN-282 | Add Reconciliation Account: the "Bank charges cost centre" list is always empty because GET /accounts/cost-centres answers 403 |
| KAN-283 | Supplier > Content tab is editable as soon as it opens (Publish online, description, images, 15 text sections) without an Edit button |
| KAN-284 | Agent list: Sort by Country does nothing |
| KAN-285 | Province list: Country sort is not A-Z; City sort does nothing |
| KAN-286 | Tax Detail: From Date search finds nothing for "01 Jan 2026" as shown; only "2026-01-01" works |
| PB2B-58 | B2B pages not in the plan behave in 3 different ways. Savings, Disruptions and Package Builder jump to Home without a message |

## Checked and NOT bugs

- Agent > Access "Password" field: it holds a dummy text, not the real password.
- The dashboard said "Monday, 14 Dec" after midnight in India. This is correct: the company runs on Dubai time, where it was still 14 Dec.
- Three suppliers share the name "Pearl Coast Dhow Cruises LLC". The signed-off rule allows the same name (PAPI-43).
- Agent and Supplier tabs other than Supplier Content open read-only until Edit is clicked.
- Script hits that were wrong (checked by hand, they work): next page on Languages, Product Type and Agent Invoices; Group sort on Feedback Questions; Name sort on Quotes; Service Type sort on Tax Detail (all rows are Hotel).
- Users list: searching "N/A" in Designation finds nothing, because "N/A" is only what the screen shows for an empty value. Not raised.

## Questions for you (not raised)

1. **The logo is the Chinese text "标识" (it means "logo").** It appears on ERP Content Studio > Branding and on every B2B page. It looks like a placeholder image. Is it uploaded on purpose?
2. **An agent "On hold" (waiting for approval) can be picked in ERP Product Search.** Example: Pennine Escapes Ltd. Blocked agents are not offered. Should On-hold agents be searchable or bookable?
3. **The allotment name "Hotel Room Allotmentkk"** (Core > Product > Allotment) has a typo in the data.
4. **Atlantis The Palm** shows the meal plan "As per contract" to agents on B2B. Agents cannot tell what is included.
5. **B2B checkout says "Travellers · 6 to fill" for 2 adults.** It counts empty fields, not travellers, and reads confusingly.

## Not done (needs you)

- **View-only role:** sign in as a view-only user in the browser pane, and I will check every screen with it.
## Toggle hierarchy test (done 15 Dec, no setting was changed)

The DMC data already has a case of "OFF at company, ON at agent", so nothing had to be switched.

| Level | Wallet payments | Wallet top-ups | Online payments | Pay balance online |
|---|---|---|---|---|
| Company > Payment Settings | No | No | No | No |
| Agent 761 Sahil Chauhan > Access (ERP) | **Yes** | **Yes** | **Yes** | **Yes** (switches are editable in Edit mode) |
| What the agent really gets on B2B | - | No top-up button | "Pay Online" greyed out, no reason shown | Settle screen opens, but "Pay Online" is greyed out |

- B2B obeys the company: the company switch wins.
- The ERP agent screen is wrong. It shows "Yes" and lets the agent switches be turned ON while the company has them OFF.
- Other parts of the same screen handle this correctly. Products the company does not sell are greyed out (Flight + Accommodation, Multi-center). Menus outside the plan show "Yes · hidden (Not in this agent's plan)".
- This is the toggle-hierarchy bug you already gave the developer, so it is NOT raised. It is extra proof for it.
- On B2B, "Pay Online" and "Pay from Wallet" are greyed out with no message saying why. Raised as PB2B-59 (B2B-042) after your OK.
