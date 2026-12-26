# Package module: retest + gap checks (DMC, 26 Dec 2026)

Scope (agreed with the user): retest the 17 Package tickets the developer moved to Ready for Testing, then do the checks the 23 Dec run skipped. Everything was done through the ERP and agent-portal screens as a user (ERP user Amrat, agent Sahil Chauhan). The API was used only to confirm what a screen showed.

## Records made or changed

| Record | What |
|---|---|
| Reservation **000836** | Sharma family, From a Package 104 (Static), 2 adults + 1 child, 17-20 Apr 2027, AED 4,350, Pending |
| Quote **QT-000234** | Nair friends (3 adults), package 104 added, 24-27 Apr 2027, AED 4,350 |
| Reservation **000839** | Vikram + Ananya Rao, package 90 booked by agent Sahil Chauhan on the portal (Heritage Suite upgrade), 17-20 Mar 2027, AED 2,788.80 on the credit line (chk_85), Confirmed |
| Package 105 | + transfer upgrade "DXB Airport to Dubai Hotel - Private Sedan", + alternate hotel Creekside Heritage Hotel |
| Package 104 | cancellation rule 30-15 days: 25% -> 20% |
| Packages 104, 90, 92 | published only for the bookings, then unpublished again (all draft now) |
| Agent 761 | already had "Holiday Package" ON (11 of 25) before this run; left as found |

## Retest of the 17 Ready tickets

| Ticket | Verdict | What was seen |
|---|---|---|
| KAN-301 | ✅ fixed | Package names show in full at 1366 and 1920 px |
| KAN-302 | ✅ fixed | 000836 (2A+1C) keeps the hotel |
| KAN-398 | ↩ back | Confirmation fixed (one package line, services "Included"); agent invoice + customer invoice still list every service price |
| KAN-399 | ✅ fixed | QT-000234, 3 adults -> 1 Triple, cost 2,863.56, margin 1,486.44 |
| KAN-400 | ✅ fixed | LPO "Occupancy Triple" + note that 2 adults pay the Double rate |
| KAN-401 | ✅ fixed | Upgrade + alternate changes are now in Audit History |
| KAN-273 | ↩ back | Cancellation rules readable now; upgrade change logged as "Upgrade products 97 -> 95" (ids); "Pricing type: Dynamic" on a Contracted package |
| KAN-402 | ↩ back | AUH option gone, "Dubai Hotel to Abu Dhabi Hotel - Private Sedan" still offered for a DXB airport transfer |
| KAN-403 | ↩ back | Room readable; at 1500 px Meal and Cost sit under the sticky Sell / Status columns (need sideways scroll) |
| PB2B-72 | ✅ fixed | Pick-up DXB Terminal 3, drop-off, 15:15, flight AI 995 saved on 000839 |
| PB2B-73 | ↩ back | Tours now have supplier + contract; hotel and transfer still have none -> no LPO for the hotel or the transfer company |
| PB2B-74 | ✅ fixed | "Booking confirmed" and the ERP reservation is Confirmed |
| PB2B-75 | ✅ fixed | Checkout says 3 nights |
| PB2B-76 | ✅ fixed | Both travellers on all 4 services |
| PB2B-77 | ✅ fixed | Upgrade shows "+AED 992.25" |
| PB2B-78 | ✅ fixed | Dynamic package not offered to an agent without Package Builder |
| PB2B-79 | ✅ fixed | Title empty + required; Mr / Mrs saved |

**12 fixed, 5 back.** Plan with comments and screenshots: `retest-26dec.json` (not applied to Jira yet: waits for the user's OK).

## New bugs raised: KAN-462 … KAN-466

| Key | Priority | Bug |
|---|---|---|
| KAN-462 | High | Contracted package sold at contract cost, margin 0 (000839 agent portal, 000831 ERP) |
| KAN-463 | Medium | Package booked by an agent: confirmation prints every service price, no package line |
| KAN-464 | Medium | Package booked by an agent: confirmation Tax 22.55, hotel VAT 101.25 + transfer VAT 9.00 left out |
| KAN-465 | Low | Excursion upgrade list: 107 attractions from other emirates, no Burj Khalifa ticket |
| KAN-466 | Low | 8 Package fields without (i) tooltip |

Plan: `new-bugs-26dec.json`.

## Gap checks (skipped on 23 Dec)

| Check | Result |
|---|---|
| Audit History | Checked on new changes: upgrades, alternates and cancellation rules now logged (raw ids remain, see KAN-273) |
| (i) tooltips | 29 on Add Package, 23 on Edit, 5 on the list, every tab covered; 8 fields missing (KAN-466). Texts read clearly |
| List | Filter + sort button on every column, sort by name works, paging 5 / 10 / 25 works (25 packages, 3 pages), Columns menu lists 9 columns (4 hidden by default). Bundles list the same |
| Column alignment | Type, From, To, Currency, Pax max, Book before: header and values start on the same edge at 1366 and 1920 px. The name column starts with the package icon (value text 34 px in), which lines up with the header |
| Documents | Confirmation, LPO, voucher, invoices of 000836; confirmation + LPO of 000839 (bugs above) |
| Agent portal | Search (new date-range form), detail, upgrade, checkout, credit-line payment, ERP result |
| View-only role | **Not done**: needs the user to sign in as the "Group" user in the browser pane |

## Seen, not raised (for the user)

- Other people's packages on DMC: "Old Dubai Heritage Break 3 Nights - May 2027" is set to 4N / 5D, and the "... Summer 2028" packages are valid only from Jan 2027 to Jan 2028. The data doesn't match the names.
- A B2B hotel booking made today by someone else (000837) also has cost = sell. This looks like KAN-233 (marked Complete) coming back. Not checked further, because it is outside Package.
- Missing fields from the 23 Dec list are unchanged. The one improvement: the package now appears on the booking confirmation.

## Overlap with the 26 Dec Jira retest session

The general retest (reports/Jira/rt26) also covered KAN-302, 398, 400, 403 and PB2B-79, with the same verdicts. KAN-398 was moved to "back" after its finding (invoices) was checked here on 000836. Only one of the two sessions should write these keys to Jira.

Scripts: `scripts/package-validation/r1-look.mjs` … `r7-gaps.mjs`. Screenshots: `26dec/shots/`.
