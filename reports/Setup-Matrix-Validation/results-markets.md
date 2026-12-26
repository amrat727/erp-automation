# Market rows C1-C13: results (fork 1, 27 Dec 2026)

Hotel **Al Ras Heritage Inn** (supplier 603). Every record was made through the ERP screens. Stay dates are May-July 2027 only.

## What was built (records-markets.json)

| Record | What |
|---|---|
| Contract **237** ARH-27-MAY-IS | 1-31 May 2027, market **Indian Subcontinent** only, BB, approved |
| Contract **238** ARH-27-JUN-GCC | 1-30 Jun 2027, market **GCC** only, approved |
| Contract **239** ARH-27-JUL-ALL | 1-31 Jul 2027, all markets, left in **Draft** |
| Allotment **53** (contract 237) | 3-6 May: 4 rooms, Indian Subcontinent market only. 10-13 May: 3 Deluxe / 6 Superior, all markets. 17-20 May: Superior only. 24-27 May with a Deluxe stop sale on 25 May. 29 May: 1 Deluxe (last room) |
| Allotment **54** (contract 238) | 1-30 Jun: 3 Deluxe / 6 Superior, all markets |
| Allotment **55** (contract 239, Draft) | 1-31 Jul: 3 Deluxe / 6 Superior, all markets |
| Booking **000860** PH261226-N84H72 | Karan Malhotra, AG-00832, Deluxe 29-30 May, USD 40.84. **Cancelled** in the ERP; the room went back to the allotment |

Rates on every contract are the same as contract 236: Superior 90/100, Deluxe 130/150 AED, cancellation 0-3 days 100%. My script also added a child band 3-12 with price 0 on 237-239; no row here uses children.

Agent **819 Horizon Global Travels Pvt Ltd** was changed on its Overview and Access tabs (portal access, login on behalf for Sahil, markets). It was **restored**: portal access off, rate and allotment markets empty, no delegates. Confirmed through the API at the end.

## Key finding: the agent's markets are not used at all

B2B (and ERP Product Search) decide the market **only from the guest nationality**. The portal sends the agent's country by default: India for both 819 and 832. The agent's **Markets** and **Allotment markets** on the Access tab have no effect. This was proved with 4 market settings on 819, plus 832, plus nationalities IN, AE and GB. → **PB2B-110** (B2B) and **KAN-520** (ERP Product Search). PB2B-70 (18 Dec, allotment markets) is the same root cause.

## Rows

Expected results follow the owner rule: agent Markets decide the rates the agent sees, Allotment markets decide the allotments it can book, no allotment = hidden, stop sale = hidden.

| Row | Setup (contract / allotment / agent rate / agent allotment) | Agent, dates | Expected | Actual B2B | Actual ERP Product Search | Result | Jira | Shots |
|---|---|---|---|---|---|---|---|---|
| C1 | Indian Subc. / Indian Subc. / Indian Subc. / Indian Subc. | 832, 3-5 May | shown | shown, USD 54.46 / 81.69 | shown, same prices | PASS | | C1-832is-may-IS-IS, C-erp-832is-may |
| C1b | Indian Subc. / all / Indian Subc. / Indian Subc. | 832, 10-12 May | shown | shown | n/a | PASS | | C1b-832is-may-IS-All |
| C2 | Indian Subc. / Indian Subc. / GCC / GCC | 819, 3-5 May | hidden | **shown** USD 54.46 / 81.69 (nationality IN) | **shown** | FAIL | PB2B-110, KAN-520 | C2-819gcc-may-IS-IS, C-erp-819gcc-may-IS |
| C3 | all / Indian Subc. / GCC | parent run on 25-27 Mar | | | | not mine | | |
| C4 | Indian Subc. / all / GCC / GCC | 819, 10-12 May | hidden | **shown** (IN); hidden only with nationality AE | n/a | FAIL | PB2B-110 | C4-819gcc-may-IS-All |
| C4 mirror | GCC / all / GCC / GCC | 819, 7-9 Jun | shown | **hidden** (IN); shown only with AE | **hidden** | FAIL | PB2B-110, KAN-520 | Cg-819gcc-jun-GCC-All, C-erp-819gcc-jun |
| C4 mirror | GCC / all / Indian Subc. | 832, 7-9 Jun | hidden | hidden with IN, **shown with AE** | hidden | FAIL (with AE) | PB2B-110 | C4b-832is-jun-GCC |
| C5 | GCC / all / GCC / **none** | 819, 7-9 Jun AE + 3-5 May IN | hidden (no allotment market) | **shown** both | n/a | FAIL | PB2B-110 (+PB2B-70) | C-819-C5-gcc-none |
| C6 | GCC / all / **none** / GCC | 819, same | hidden (no rate market) | **shown** both | n/a | FAIL | PB2B-110 | C-819-C6-none-gcc |
| C6b | agent with **no markets at all** | 819, 3-5 May (screen) + Jun AE | hidden | **shown** | n/a | FAIL | PB2B-110 | C-819-nomarkets-may-ui |
| C7 | Indian Subc. / Superior only / Indian Subc. | 832, 17-19 May | Superior only | Superior only, USD 54.46 | n/a | PASS | | C7-832-superior-only |
| C8 | last room (1 Deluxe on 29 May) | 832, 29-30 May | bookable; hidden once booked; back after cancel | booked 000860; after it Deluxe **hidden**, Superior still shown; allotment used 1/1; after the ERP cancel balance back to 1 | n/a | PASS | | C8-b2b-last-room, C8-b2b-confirmed, C8-cancel-dialog |
| C9 | stop sale on Deluxe 25 May | 832, 24-25 / 25-26 / 24-26 / 26-27 May | Deluxe hidden only on stays that touch 25 May | 24-25 both rooms; 25-26 Superior only; 24-26 Superior only; 26-27 both | n/a | PASS | | C9a..C9d |
| C10 | contract **Draft** + allotment | 819 and 832, 6-8 Jul, IN and AE | hidden | hidden | hidden | PASS | | C10-819gcc-jul-draft, C10b-832-jul-draft |
| C11 | supplier Blocked | parent does it last | | | | not mine | | |
| C12 | B2B access off (Overview Portal access off) | 819 | can't work as the agent | 819 leaves the "Work as Another Agent" list. In an **open** session the next search gets 401 "Your access to act for Horizon Global Travels Pvt Ltd was withdrawn or has ended. You're back on your own account" and the portal falls back to Sahil | n/a | PASS | | C12-live-after-off |
| C13 | market changed while logged in | 819 | the new market applies on the next search | can't pass: no market setting has any effect (4 settings tried) | n/a | FAIL (blocked by PB2B-110) | PB2B-110 | |

Totals: PASS 7 (C1, C1b, C7, C8, C9, C10, C12). FAIL 8 (C2, C4, C4 mirror ×2, C5, C6, C6b, C13), all one root cause. C3 and C11 belong to the parent.

## Other observations (not raised)

- First booking try for C8: `/checkout/terms` came back with title/price null and "Terms on request — confirmed by our team", then `/checkout` returned 409 "This price has expired — search again", seconds after the search. The second try worked: terms "Free until 26 May", booking confirmed. It didn't happen again, so it isn't raised. PB2B-106 (from another fork) has the same "price expired" message for a stop sale.
- Portal **Cancel booking** for 000860 failed: the quote said `canActDirectly: true`, but confirm said "Cancelling ... needs your agency's approval for the Agent role ... still booked". This is the existing **PB2B-102**, so it was cancelled in the ERP instead.
- The B2B room card doesn't say "1 room left" for the last allotment room (C8). Possible missing feature, for the user.
- An allotment date-range row with **0 units** saves no day at all (20 Mar in allotment 52). The effect is the same (no allotment = hidden), so it isn't raised.
- The allotment "Sell at contract" list offers a **Draft** contract (239, marked "· Draft") and saves the link. Owner question: should an allotment be linkable to an unapproved contract?
- The hotel shows "Unrated" on B2B because the matrix supplier has no star rating set (our data, not a bug).

## Owner questions

1. Confirm the rule: should the agent's **Markets** decide the rates, or the guest nationality? Today only the nationality counts (PB2B-110 / KAN-520 are raised on the rule we were given on 18 Dec).
2. May an allotment be linked to a Draft contract?

## Not checked

- Audit History entries for the 819 market and access changes. Shots C-819-*.png show the screens before and after Save.
- C3 and C11 (parent).
