# Contracts module validation - DMC, 23 Dec 2026

Done as a contracting user on ERP screens. The API was used only to confirm saved values and audit entries.
- Supplier: **DXB-195 Al Wasl Desert Adventures LLC (id 602)**, created in the Supplier run the same day (see `../Supplier-Validation/RESULT.md`).
- Agent for Product Search: Blue Lagoon Travels Pvt Ltd (USD, rate 0.2722940776).

## Records created (realistic, kept)

| Record | What |
|---|---|
| Product 228 | Evening Desert Safari with BBQ Dinner: Dubai, per pax, max 6, child to 11 |
| Product 229 | Private Transfer Dubai - Sedan: up to 3 guests, landmarks DXB, Burj Khalifa, The Dubai Mall, Dubai Marina, Palm Jumeirah |
| Contract 232 | Al Wasl Evening Desert Safari 2027 (AWDS-2027): 01 Jan-31 Dec 2027, adult 150 / child 115 AED, priority 2, Approved |
| Contract 233 | Al Wasl Evening Desert Safari - Festive 2027 (AWDS-FEST27): 20-31 Dec 2027, adult 195 / child 140, priority 1, Approved |
| Contract 234 | Al Wasl Private Transfers Dubai 2027 (AWPT-2027): route grid, seasons "Contract period" (Jan-May) and "Summer" (Jun-Dec), Approved |
| Contract 235 | Al Wasl Evening Desert Safari 2028: roll-over of 232, +5 %, Draft |
| Contract 217 (Bastakiya, our hotel) | Group rates added: Group from 5 rooms, Winter 06 Jan-15 Apr 2027 group cost 15 % below normal; re-approved |

## Results

| Check | Result |
|---|---|
| Product form: required fields, max capacity ≥ 1 | OK. The empty Add form already says "Unsaved changes" (KAN-453) |
| Contract form: sell-to after valid-to, sell-from after sell-to, priority -1, rate outside validity, 150 % cancellation | Blocked on the form |
| Valid-to before valid-from | Shows an error, but Save goes through and saves the OLD date (KAN-450) |
| Negative price / negative book-before | Only the server refuses, with a technical "Something went wrong" message (KAN-451) |
| Same priority, overlapping dates (owner rule) | Refused at approval |
| Edit an approved contract | "Save and return to Draft?" dialog, then re-approval needed. OK |
| Activity pricing, 2 adults + child 8, 15 Mar 2027 | USD 113.00 = (2×150 + 115) AED. OK |
| **Priority when pricing**, 24 Dec 2027 | Festive contract ignored at priority 0 or 1: the year-round contract still prices it (USD 113.00). Festive prices (USD 144.32) only when the year-round contract is switched off. **KAN-449 High** |
| Deactivate / activate contract | Confirm dialogs and toasts work; both logged in audit. OK |
| **KAN-249** transfer route grid | **Passes in ERP Product Search** (table below). Not checked: the B2B agent portal and the 390 px phone view |
| **KAN-250** hotel group rates | **Passes**: Copy Normal Rates gives 42 rows, "Group from" is needed (a warning shows without it). With Group from 4: 3 rooms = normal USD 205.85 per room; 4 rooms = group USD 174.98 with the condition "Group rate — for bookings of 4 rooms or more." (5 rooms can't be tested: the allotment has 4 Courtyard rooms a night.) Not checked: Rate Check (owner: skip), Excel import/export |
| Copy or roll over | Years 0-5, uplift -50 % to 200 %, name required. The 2028 copy is correct (dates +1 year, prices +5 %, Draft), but the code is lost (KAN-459) |
| Contracts list | Column filters work. No sort and a mixed default order (KAN-458). Chained Desert Falcon names (KAN-456). Header offset already in KAN-430 |
| Audit History | Every change is captured (create, rates, bands, approve, draft, priority, deactivate, seasons, grid). Wording problems: raw ids, unnamed rows (KAN-452), route prices shown as "#19..#36" (KAN-457) |
| Product Search activity card | Doesn't show the supplier, so two identical product names can't be told apart (KAN-460) |
| **Supplier piece 2: block while in use** | Blocking 602 gave no warning (KAN-455). Its safari and transfer disappear from search (OK) and approving its contracts is refused (OK), but **contract edits still save** (KAN-454). Unblocked: everything comes back. Audit logs both changes |

### KAN-249 route grid prices (agent Blue Lagoon, USD)

| Route | Date | Guests | Expected | Shown |
|---|---|---|---|---|
| DXB → Burj Khalifa | 15 Mar 2027 | 2 | AED 150 = 40.84 | 40.84 ✔ |
| Burj Khalifa → DXB (return overridden, amber) | 15 Mar 2027 | 2 | AED 175 = 47.65 | 47.65 ✔ |
| The Dubai Mall → Palm Jumeirah (empty cell) | 15 Mar 2027 | 2 | not listed | not listed ✔ (other suppliers' flat transfers still show) |
| DXB → Burj Khalifa, 2 sedans | 15 Mar 2027 | 4 | AED 300 = 81.69 | 81.69 ✔ |
| DXB → Burj Khalifa, Summer season (copied grid, changed to 120) | 15 Jul 2027 | 2 | AED 120 = 32.68 | 32.68 ✔ |

Also checked: typing A → B fills B → A; the overridden return shows amber; the diagonal is disabled; seasons can't overlap ("each date belongs to one season").

## Bugs raised

| Jira | Priority | What |
|---|---|---|
| KAN-449 | High | Contract priority ignored when pricing; festive rates never sold |
| KAN-450 | Medium | Valid-to error shown but Save stores the old date |
| KAN-454 | Medium | Blocked supplier's contracts can still be edited and saved |
| KAN-451 | Low | Negative price / book-before only refused by the server, with a technical message |
| KAN-452 | Low | Contract audit: raw ids, unnamed rows, commission defaults |
| KAN-453 | Low | Add product form says "Unsaved changes" on open |
| KAN-455 | Low | No warning when blocking a supplier with live contracts |
| KAN-456 | Low | Desert Falcon contract names chained with other products' names |
| KAN-457 | Low | Route price audit entries don't name the route |
| KAN-458 | Low | Contracts list can't be sorted; mixed default order |
| KAN-459 | Low | Roll-over copy loses the contract code |
| KAN-460 | Low | Activity search card doesn't show the supplier |

Missing fields (not in Jira, per the user's instruction): `Contract-Missing-Fields-23Dec2026.xlsx`, 8 fields.

## Waiting for the user / owner
- Jira retest updates for KAN-249 and KAN-250: both pass in ERP. Status not changed yet, waiting for the user's OK.
- Owner: child priced above adult is allowed (Q-43). Should a contract name be allowed twice? Should a product without landmarks (Desert Falcon "DXB Airport to Dubai Hotel") be offered on any route, e.g. Dubai Mall → Palm?

Scripts: `scripts/contract-validation/` (p0-p14, build-missing-fields.mjs). Screenshots: `shots/`.
