# Agent module - real-user validation (DMC, 23 Dec 2026)

Run as a sales / reservations user (Amrat) through the ERP screens, with the B2B portal (Sahil Chauhan, "Work as Another Agent") for the agent's view. API calls were used only to confirm what was saved.

## Records created (all realistic, all ours)

| Record | What |
|---|---|
| Agent **AG-00832** Blue Lagoon Travels Pvt Ltd | Mumbai, India. Default USD (7 days before arrival), second currency AED (15 days after invoice), credit USD 20,000. Contacts Rohit Deshmukh (Owner, primary) and Sneha Kulkarni (Accounts). Address 402 Kanakia Wall Street, Andheri East 400093. 10 products, market and allotment market Indian Subcontinent. Portal access on, no login or password; Sahil Chauhan may sign in on its behalf. Status Approved, Active |
| Reservation **000833** | "Mehta Family - Dubai Feb 2027", 10-14 Feb 2027, 2 adults, Bastakiya Courtyard Courtyard Room, Room Only, USD 411.71. Line confirmed (BCH-60417), reservation Confirmed |
| Invoice **INV-2026-00036** | USD 411.71, due 3 Feb 2027 (worked out from the agent's terms) |

The test changes that were put back: a 157-character name, Corniche's e-mail, Blocked, and credit limits of 5,000 and 15. Every change shows in Audit History.

## What was checked

| Check | Result |
|---|---|
| Add Agent: required fields (empty Save) | OK: 5 clear messages |
| Contacts, address, second currency, credit, products, markets, on-behalf | All saved as typed |
| Status: On hold -> Approved -> (On hold not offered) -> Blocked -> Approved | OK (owner rule kept). Blocking gives no warning: **KAN-422** |
| Credit limit: minus sign, letters, "1e5", empty | Minus and letters can't be typed; empty = "Enter a credit limit above 0" |
| Payment days 400 / 366 / -1 / 365 / 0 | OK: "0 to 365". Typing into the box doesn't work: **KAN-416** |
| Name 157 characters | Saved: **KAN-417** |
| Duplicate e-mail of another agent | Saved: **KAN-418** |
| Malformed e-mail | OK: "Enter a valid e-mail address" |
| **Audit History** (list and every tab) | Create, contacts, addresses, currencies, credit (old -> new + note), products, markets, status, name, e-mail, on-behalf reason are all logged with user and time. Problems: spurious "Portal menus" entry and double save (**KAN-423**); create entry shows the limit as "15000" but changes show "USD 15,000.00" |
| Agent in a booking | Correct agent fills USD, Corporate Rate, nationality India; hotel priced in USD; sell = cost (no markup, owner rule). Two same-name agents can't be told apart: **KAN-419** |
| Invoice due date | Form shows it empty (KAN-394, already raised); the server saves the correct date, 3 Feb 2027 |
| Credit used by the invoice | ERP 19,588.29 available (correct). Ledger empty: **KAN-420**. Portal still shows $20,000: **PB2B-94** |
| Portal (on behalf) | USD, booking #000833 Confirmed with $411.71 due, Hotels / Activities / Transfers / Visa only. Greeting "Good afternoon, Blue": **PB2B-95** |
| On-behalf activity | Sign-in and sign-out logged on both agents |
| Blocked agent | Removed from reservation and quote pickers and from the portal's Work as list. OK |
| Deactivate (Active switch) | OK: "Still in use - 9 records", Cancel keeps it |
| List | Search by name, code and e-mail OK; sort OK; Columns menu OK; status filter All / Approved / On hold / Blocked. At 1366 px, e-mails are cut (with "...") |
| (i) tooltips (Add, 4 tabs, view and edit) | Mostly clear. Account manager can't be changed: **KAN-421**. Portal access explained two ways: **KAN-425**. 4 menus have no (i): **KAN-426** |
| Access edit counter | Stays at "0 of 25 on" until saved: **KAN-424** |
| Column alignment | See reports/UI-Consistency/Column-Alignment-23Dec2026 (all screens) |
| View-only role | Not re-run: KAN-318 (view-only user can edit an agent) is still To Do |

## Bugs raised (13)

KAN-416 to KAN-426 (epic KAN-10) and PB2B-94, PB2B-95. Details are in bugs-23dec.json and bugs-23dec-b2b.json.

## Retests (Jira not changed yet, waiting for your OK)

- **KAN-275** (Ready for Testing): a credit-limit change is now logged once, old -> new with the note, so that part is fixed. The "Theme bg patten" part (Users screen) was not checked. Small leftover: the create entry shows "15000" while changes show "USD 15,000.00".
- **KAN-205** (Ready for Testing): Portal menus no longer have a "Book" tab; Flight + Accommodation and Multi-center are offered as products; the product picker is the new tile layout. Looks fixed.
- **KAN-394**: the due date is still empty on the form, but the saved invoice has the right date (3 Feb 2027 for "7 days before arrival"), so this is display only.

## Owner questions

1. Deactivating an agent "puts an approved agent On hold" (says the dialog), but the rule is that an Approved agent can't go back to On hold. Which one is right?
2. Typing "-5000" as a credit limit saves 5,000 without a message (the minus is dropped). Is that acceptable, or should it say "no minus amounts"?

## Missing fields (for you, not Jira)

10 fields are listed in Agent-Missing-Fields-23Dec2026.xlsx (2 High, 6 Medium, 2 Low):
- GSTIN / PAN / trade licence / IATA
- Security deposit or guarantee
- Credit review date and credit hold
- Agreement validity
- Phone and website
- Desk location and client type
- More list columns
- Search in Audit History
- Agency contact roles
- Agent markup on the agent screen
