# Groups B + C - create / edit / delete and bad input (26 Dec 2026, DMC, screens)

## B - passes
- Rule 14 HTL-AGH-10 (Markup, agent Arabian Gulf Holidays LLC 807, Hotel, 27 Dec 2026-31 Dec 2027, 10%, priority 5) created on screen; API read-back = what was typed.
- Edit form (opens as a tab "Price Rule - HTL-AGH-10") shows every saved value. Edit 10 -> 12% saved (list + API), back to 10%.
- Active off / on saved (isActive false / true).
- Delete: tested on rules 15-19 (API) - 204, then 404. Screen delete + Audit History still to check (group B9/B10 at clean-up).

## C - bad input (agent 819 Horizon Global only)
| Case | Result |
|---|---|
| value -10, 0, empty | refused, but only "Check the highlighted fields" (KAN-497) |
| 1000 % | refused "a percentage can't exceed 500%" |
| Amount 1,000,000 | SAVED id 15 -> KAN-493 |
| To before From | refused, no text (KAN-497) |
| validity 01-31 Jan 2025 | SAVED id 16, list says Expired -> KAN-494 |
| overlapping periods | refused, no text (KAN-497) |
| Booked from after until | refused "Sale to is before sale from" |
| min > max / negative min | refused "Max is below min" / "Can't be negative" |
| duplicate code | refused 409 "already used by another price rule" |
| code with spaces, 25 chars | SAVED as HGTHOTELMARKUP202 (17) -> KAN-495 |
| code HGT/HTL#11 | refused "Letters, digits, - and _ only" |
| description 300 chars | SAVED, cut to 150 -> KAN-496 |
| HTML in description | saved, shown as plain text (escaped) - not a bug |
| priority -1 | refused "Priority is 1 or more" |
Rules 15-19 deleted (204 -> 404).

## D (first result)
- ERP Product Search ignores the rule for hotels: Bastakiya 420 / 420 margin 0 for agent 807 while Simulate gives 462 -> KAN-492 (High). Activities: same, in KAN-194 retest (helper G).
