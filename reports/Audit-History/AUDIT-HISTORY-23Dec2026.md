# Audit History, system-wide check (DMC, 23 Dec 2026)

**Owner rule:** every change on every screen must be captured in Audit History. A screen that changes data without one, or a change missing from it, is a bug.

## How it was checked

1. **Screens:** all 87 screens from the 15 Dec list, plus 43 addresses read from the ERP app itself. The 43 include the Operations screens and the Finance screens added since 15 Dec. On every page, every Audit History or History control was opened and read:
   - entry count, user, date and time;
   - old → new values;
   - raw ids, JSON, code names, file paths, or "this record" instead of a name;
   - text cut off.

   Saving was blocked, so the crawl changed nothing. The script is scripts/audit-validation/crawl.mjs and the results are in crawl-23dec.json.
2. **Changes:** the full trail of each record changed between 20 and 23 Dec was compared with what was actually done (scripts/audit-validation/ledger.mjs). Records: agent AG-00832; reservations 000824, 000828, 000829, 000833; quote QT-229; enquiry ENQ-30; packages 104 and 106; supplier 548; guide 90; asset 88; driver 76; assignment rule 4; allowance rates.

## Captured correctly

- **Agent AG-00832:** all 23 changes are logged with old → new values (create, contacts, addresses, currencies, credit limit with note, products, markets, status, name, e-mail, portal access, on-behalf grant).
- **Reservations:** create, lines, confirmations and numbers, status changes, cancellation with its reason, charge line, invoices, receipts, refunds, supplier payments, and driver/vehicle assignments.
- **Quotes:** lines, markups, publish, accept, book.
- **Enquiry:** status, assignment, replies, attachment.
- **Package:** create, publish, edits.
- **Supplier 548:** content, phone, portal rights, block / approve.
- **Operations:** guide, resource type, assignment rules, allowance rates. The data is stored, but see KAN-440: no screen shows it.

## Fixed since 15 Dec

- Status, Sales Channel, Flex, State, Market, Desk Location, and supplier contacts / financials now have Audit History.
- **KAN-273 (raw ids):** looks fixed on Journals, Invoices, Contracts and Resource Mapping (for example "Approved by Amrat"). Raw ids remain only on Enquiries (KAN-437).
- **KAN-275 (credit logged twice):** the credit part is fixed; each change is logged once with its note.

## Bugs raised (11)

| Jira | Priority | What |
|---|---|---|
| KAN-429 | Medium | Content Studio: 10 of 12 screens have no Audit History; Documents and Email Templates show the same list |
| KAN-434 | Medium | Travellers added on a reservation are never logged (000828: 4, 000829: 2) |
| KAN-435 | Medium | Package page shows all packages' history (141), not its own; cancellation rules shown as "PackageCancellationRule" |
| KAN-436 | Low | "updated / inactivated this record" with no name: Room Categories, Exchange Rates, Tax Detail, Accounting Settings, Feedback Questions, Enquiries (regression of KAN-274) |
| KAN-437 | Low | Enquiry History: "Agent 831", "Quote 227", "Assigned user 33", "InProgress", internal file name |
| KAN-438 | Medium | Excursion Setup still has no Audit History (KAN-276 is closed) |
| KAN-439 | **High** | Finance: 8 money screens with no Audit History (Wallet vs GL, Payables, Accrual, Supplier Statements, Refund Payouts, Receivables, External Payments, Journal Approvals) |
| KAN-440 | Medium | Operations: 11 screens with no Audit History (Vehicle Categories, Assignment Rules, Run-sheet, Equipment, Allowance Sheets and Rates, Settings, 3 bulk screens, Reservation Upload) |
| KAN-441 | Medium | Radio issue / transfer / return and driver Farhan's 22–23 Dec edits are not logged |
| KAN-423 | Low | Agent Access save logs a false "Portal menus" change and saves twice (Agent run) |
| KAN-401 | Low | Package upgrades and alternates are not logged (Package run) |

**Earlier tickets on the same theme:** KAN-405 (B2B booking: travellers and add-ons not logged), KAN-410 (promotions and extras), KAN-314 (long text cut at 512 characters, still To Do), KAN-315.

## Not covered

- **Extranet screens:** they need the supplier's password, so they were checked from the ERP side only (supplier 548's History).
- **Screens with nothing to log:** Finance reports, Help, Chat, Notifications, Product Search, Playground, Reports and Dashboard are read-only.
- **Screens not switched on for DMC:** Leads, Providers, Plans, Discount Offers, Coupons, Agent Tiers, Disruptions and the System errors / environment / file-storage pages open the dashboard.
- **Every history beyond its first page:** the crawl reads the first page of each history; the changes check covered the records listed above in full.
- **KAN-314 (512-character limit):** needs a real long-text edit; not done.

## A miss of mine

The 15 Dec crawl had already found the Content Studio and Finance screens with no Audit History. I raised only 5 screens then (KAN-276). Every gap is now raised, and the rule is saved so it can't happen again.
