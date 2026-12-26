# Groups D + F - does the rule change the price; Simulate (26-27 Dec 2026)

Rule used: 14 HTL-AGH-10 (agent 807 Arabian Gulf Holidays, Hotel, 27 Dec 2026-31 Dec 2027, +10%).

## D - real prices
- ERP Product Search (screen) and POST /hotel/search?agentId=807: Bastakiya Courtyard RO 420 / Supplier 420 / Margin 0.00, every room and board = cost. Rule ignored -> **KAN-492 (High)**. Activities: same in the KAN-194 retest (helper G).
- B2B portal as Sahil Chauhan (no rule): Bastakiya 420, Creekside 420 - other agents are not touched by rule 14 (correct).
- Arabian Gulf Holidays is not in Sahil's "Work as Another Agent" list, so the portal side for agent 807 could not be seen.
- A rule for Blue Lagoon AG-00832 (which IS in Sahil's list) was blocked by the session's safety check, so the portal price effect for % / Amount / Commission / rounding / filters / priority is NOT tested yet.

## F - Simulate (API + screen)
| Input (agent 807, net AED 420 unless said) | Result |
|---|---|
| hotel, 10 Feb 2027 | +42 -> 462, HTL-AGH-10 wins |
| activity | no match, 199.50 |
| travel 26 Dec 2026 (day before) | no match |
| travel 31 Dec 2027 (last day) | +42 |
| travel 01 Jan 2028 | no match |
| agent 819 | no match |
| USD 100 | +10 -> 110 USD |
| net 0 / -100 | 400 "Enter a net amount greater than zero." |
| no travel date | matches (company date is already 27 Dec in Asia/Dili) |
| unknown agent | 404 |
| product "Hotel" (capital) | matches |
| screen dialog, no date | Net 420, Added 42, Agent pays 462, "Applies" |
| screen dialog, 05 Jan 2028 | "No price rule matches - the agent pays the net price." |

## B10 Audit History
- Created / Inactivated / Reactivated / Removed are recorded with user and time, row and screen level.
- Value changes 10 -> 12 -> 10 are NOT recorded -> **KAN-498 (High)**.
- Times shown as GMT+9 (company time zone Asia/Dili, already known from the Enquiry run).

## Missing fields (for the owner, not Jira)
1. Amount markup: no choice of **per booking / per night / per room / per person**. Nothing says which one Amount means.
2. No **room type / room category** condition (only meal plan and star rating).
3. No **child / infant** handling (e.g. no markup on free children).
4. No **package / contracted package** condition beyond service type "Packages".
5. No **market or nationality for B2C** customers (Nationality is "the agent's nationality").
6. Online supplier list has only TBO and HotelBeds (others must be typed).
7. No way to **copy** a rule, or to see which bookings a rule priced.

## Not done yet (waiting)
- E (several rules / priority), D price effect per filter, G (booking, quote, invoice, cancel): need more test rules -> blocked, waits for the user to allow rule creation.
- H view-only role: needs the user to sign in with the "Group" login.
- Clean-up: rule 14 HTL-AGH-10 is still live (agent 807 only); delete on screen at the end (also checks screen delete).
- Commit + push of reports/Price-Rules-Validation: blocked, waits for the user.

## 27 Dec - approved run of HTL-BLT-10
- The rule saved on agent **769** (AG-00769, the other "Blue Lagoon Travels Pvt Ltd"), not 832: the Agent picker shows both with the same name and no code. Rule 20 deleted through the screen ~2 min later (B9 screen delete: clear confirmation, works). Bug **KAN-499** (KAN-419 fix did not reach Price Rules / Simulate pickers).
- Portal price checks still not done: need a rule on 832, picked as the SECOND "Blue Lagoon" line.

## 27 Dec - D / E on the B2B portal as AG-00832 (rule 21 HTL-BLT-10, edited through the API between steps; screen edit itself proven in B7/B8)
Net prices: Bastakiya Courtyard RO USD 114.36 (AED 420), BB USD 148.67 (AED 546).
| Step | Portal RO / BB | Verdict |
|---|---|---|
| +10% | 125.80 / 163.54 | OK |
| Amount 50 | 164.36 / 198.67 | +USD 50 - amount has no currency -> **KAN-504** |
| Commission 10% | 127.07 / 165.19 | net / 0.9 (commission = 10% of sell); unexplained on screen (KAN-490) |
| Round Up / Down | 126 / 164 - 125 / 163 | OK |
| Meal plan BB | 114.36 / 163.54 | OK |
| Star 4 (both hotels 4*) | 125.80 / 163.54 | OK; star-3 rule matches only a 3* price (Simulate) |
| Min 20 / Max 5 | 134.36 / 168.67 - 119.36 / 153.67 | OK (amount in price currency, KAN-504) |
| Booked until 26 Dec 2026 | 114.36 / 148.67 | OK |
| Travel from 01 Mar 2027 (search Feb) | 114.36 / 148.67 | OK |
| Switched off | 114.36 / 148.67 | OK |
E: rule 22 HTL-BLT-15 (+15%, priority 1) beats HTL-BLT-10 (priority 5): Simulate 483, portal 131.51 - OK. Priority 9 vs 5 -> 10% wins - OK. Same priority 5 on both: saved, no warning, +15% silently wins -> **KAN-506**. Supplier filter 547 (Bastakiya) -> 15%, 408 (Creekside) -> 10% - OK.
E33 (agent rule vs everyone rule) not done: an everyone rule would touch real agents.
