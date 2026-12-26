# Price Rules validation - result

Finance > Configuration > Price Rules. Tested 26-27 Dec 2026 on **DMC**.
Plan: [scenarios.md](scenarios.md). Details: findings-A.md, findings-BC.md, findings-DF.md, findings-G.md, findings-G-pricing-paths.md, findings-H-ui.md. Screenshots: shots/.

## 1. Summary

- We tested the Price Rules screen: the list, the form, saving, editing, deleting, bad input, Simulate, and real prices.
- We worked on DMC, and every rule was for **our own agents only**: 807 Arabian Gulf Holidays, 819 Horizon Global, 832 Blue Lagoon (AG-00832). Real agents were never touched.
- **Big problem 1:** the ERP back office (Product Search) ignores price rules for hotels. Bastakiya shows 420 with margin 0, but Simulate says 462 (KAN-492, High).
- **Big problem 2:** if you change a rule's value (10% to 12%), Audit History does not record it (KAN-498, High).
- The B2B portal works well: percent, amount, commission, rounding, filters, dates and priority all gave the right price.
- **Verdict:** the screen and the portal mostly work. It is not ready for real use until the back office applies the rules and value changes are audited. 23 bugs raised (22 KAN + 1 PB2B).

## 2. Coverage

| Group | Status | Why |
|---|---|---|
| A. Screen basics | Done | List, form, empty Save, tooltips all checked. 5 bugs. |
| B. Create / edit / delete | Done | Create, reopen, edit, on/off, delete on screen, Audit History all checked. |
| C. Bad input | Done | 15 bad inputs tried. Most refused, 4 saved by mistake, poor messages. |
| D. Does the rule change the price | Partly | Portal fully tested for hotels. ERP Product Search ignores rules. Transfers / visas / market / nationality filters not tried. |
| E. Several rules at once | Partly | Priority and same priority tested. Agent-vs-everyone rule skipped (would hit real agents). |
| F. Simulate | Done | 13 cases. Simulate matches the portal price. |
| G. Booking and finance | Partly | Portal booking 000848 priced right (margin 10%); quote search ignores rules; portal cancel failed (PB2B-102), ERP cancel OK. Invoice not posted. |
| H. Roles, look, docs | Partly | Tooltips, missing fields and UI review done (6 bugs). View-only role not done. |

## 3. What works

- The list opens, sorts, pages and has Edit / Delete / Audit History on each row.
- A rule saves, and opening it again shows exactly what was typed.
- Edit, switch off and switch on all save correctly.
- Delete on screen removes the rule - but deleting is not allowed in Pilot (deactivate only), so this is bug KAN-513.
- Audit History records Created, Inactivated, Reactivated and Removed, with user and time.
- Many bad inputs are refused with a clear message: 1000%, Booked from after until, min above max, negative min, duplicate code, bad code characters, priority -1.
- HTML in the description is shown as plain text (safe).
- Simulate gives the right answer: +10% on 420 = 462, first and last day of the period match, the day after does not, other agents do not match.
- B2B portal for Blue Lagoon AG-00832 (net RO USD 114.36 / BB USD 148.67):
  - +10% gave 125.80 / 163.54. Right.
  - Round Up / Down gave whole numbers. Right.
  - Meal plan, star rating and supplier filters only changed the matching prices. Right.
  - Min / Max amount, "booked until", travel dates and switched-off rule all behaved correctly.
  - Lower priority number wins (priority 1 beats priority 5). Right.
- A rule for one agent does not change the price other agents see.

## 4. Bugs raised (Jira KAN, epic KAN-7, assigned Sahil Chauhan)

| Key | Priority | Summary |
|---|---|---|
| KAN-487 | Low | No (i) tooltip on Description, Notes, Sales channel, Agent, Branch, Department, Service, Destination country, period columns |
| KAN-488 | Low | Empty Save says "Something went wrong" (sounds like a crash) |
| KAN-489 | Medium | First travel period is pre-filled 27-31 Dec 2026 only (5 days) |
| KAN-490 | Low | Nothing explains what type "Commission" does |
| KAN-491 | Low | Star rating offers 6 and 7 stars |
| KAN-492 | **High** | ERP Product Search ignores price rules for hotels (420, margin 0, Simulate says 462) |
| KAN-493 | Medium | An Amount markup of 1,000,000 is saved (percent is capped at 500%, Amount has no limit) |
| KAN-494 | Low | A rule fully in the past (Jan 2025) can be saved, shows "Expired" at once |
| KAN-495 | Low | Code with spaces is silently changed and cut ("HGTHOTELMARKUP202") |
| KAN-496 | Low | Description over 150 characters is cut with no message |
| KAN-497 | Low | Wrong travel period rows only say "Check the highlighted fields", no real message |
| KAN-498 | **High** | Changing the markup value is not recorded in Audit History |
| KAN-499 | Medium | Agent picker shows two "Blue Lagoon Travels Pvt Ltd" with no code; rule saved on wrong agent 769 (deleted) |
| KAN-504 | Medium | Amount markup (and Min / Max) has no currency: "50" means AED 50 or USD 50 depending on the price |
| KAN-506 | Low | Two rules can have the same priority, no warning, one wins silently |
| KAN-507 | Low | List: Notes line cut with "…" at 1366 px, no tooltip |
| KAN-508 | Low | List: Current value column can't be sorted |
| KAN-509 | Low | Priority field keeps a leading zero, drops "-", accepts 0 and 2.5 |
| KAN-510 | Low | Simulate without agent: "Something went wrong" toast, field not marked |
| KAN-511 | Low | Simulate dialog doesn't match the form (city free text, "None" vs "Any", button place) |
| KAN-512 | Low | Type dropdown has no accessible label |
| KAN-513 | **High** | Price rules can be deleted; the system rule is deactivate only |
| PB2B-102 | Medium | Portal cancel while "Working as" an agent: promised "Cancelled now", then fails (AMD-73 Failed) |

Activities in the ERP: same problem as KAN-492, followed in the KAN-194 retest.

## 5. Missing fields for the owner (not bugs, not in Jira)

1. Amount markup: no choice of **per booking / per night / per room / per person**.
2. No **room type / room category** condition (only meal plan and star rating).
3. No **child / infant** handling (for example, no markup on free children).
4. No **package / contracted package** condition beyond service type "Packages".
5. No **market or nationality for B2C** customers (Nationality means the agent's nationality).
6. Online supplier list has only TBO and HotelBeds.
7. No way to **copy** a rule, or to see which bookings a rule priced.

## 6. Questions for the owner

1. Should the ERP back office (Product Search, quotes, reservations) apply price rules the same way as the B2B portal? Today only the portal does (KAN-492).
2. What should "Commission" mean? Today 10% commission sells at net / 0.9 (127.07 on 114.36), so commission = 10% of the sell price. Is that right?
3. Which currency should an Amount markup use? The rule's own currency, the company currency (AED), or the agent's currency? Today it uses the price's currency (KAN-504).
4. Does Amount mean per booking, per night, per room or per person?
5. When two rules have the same priority, should the screen refuse it, warn, or add them up?
6. Should a rule with a past-only period be allowed (for history), or refused?

## 7. Data created and cleaned up

| Rule | Code | Agent | State |
|---|---|---|---|
| 14 | HTL-AGH-10 | 807 Arabian Gulf Holidays | Deleted on screen 27 Dec |
| 15-19 | bad-input tests | 819 Horizon Global | Deleted (checked: 404) |
| 20 | HTL-BLT-10 | 769 (wrong Blue Lagoon, KAN-499) | Deleted on screen ~2 min after save |
| 21 | HTL-BLT-10 | 832 Blue Lagoon AG-00832 | Deleted on screen 27 Dec |
| 22 | HTL-BLT-15 | 832 Blue Lagoon AG-00832 | Deleted on screen 27 Dec |

The Price Rules list is empty again (checked 27 Dec), as it was before. (Rules 12 and 13 were helper G's KAN-247 / KAN-194 retest rules, deleted by that run.)

**Booking:** 000848 (PH261226-PSQ4YJ), B2B as AG-00832, Bastakiya Courtyard Room BB 10-11 Feb 2027, Mr Rohan / Mrs Priya Mehta, USD 163.54 - **Cancelled** from the ERP (free, no charge). Portal amendment AMD-73 left as Failed (PB2B-102). No quote or invoice created.

## 8. Not done and why

- **View-only role (H42):** needs the user to sign in with the "Group" login.
- **Agent rule vs everyone rule (E33):** skipped. An "everyone" rule would change prices for real DMC agents.
- **Portal for agent 807:** Arabian Gulf Holidays is not in Sahil's "Work as Another Agent" list, so its portal price could not be seen (tested on 832 instead).
- **Transfers, visas, market / nationality / agent tier filters (D24, D26):** not tried yet.
- **Currency conversion on the portal (D30):** only seen through KAN-504; Simulate with USD 100 gave +10 USD.
- **Commit + push of this folder:** waits for the user.

## 9. UI review
Read-only review at 1366 and 1920 px (findings-H-ui.md). Works: table fits, sticky header, filters, empty state, sorting, paging, Columns, Audit History, Tab order, section collapse, searchable dropdowns, date typing, Add Period continues dates, last period can't be removed, Cancel asks "Discard unsaved changes?", same look as Exchange Rates / Tax. Bugs: KAN-507..512.

## 10. Quote & reservation pricing paths
(findings-G-pricing-paths.md) Hotel search with forQuote true (Quote screen) ignores the rule like Product Search; POST /contracted/price applies it (420 -> 462). The portal applies it, and booking 000848 was saved with the right margin. Added as a comment to KAN-492.
