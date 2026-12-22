# Accounts screens + reports validation – plan (22 Dec 2026)

Company: **DMC** (live accounting, real data). Everything is done **on the ERP screens, as an accountant would**. The API is used only to confirm.
Nothing runs until you say **"OK accounts"**.

## The idea in one line
We write down **every entry we post**, with its debit, credit, account and amount, in our own workbook (the "expected book").
Then we check that **every number in every report** equals what our book says.
Other people also post on DMC, so each report is checked twice:
1. **Before/after difference**: report after minus report before = exactly our entries, to the fils (0.01).
2. **Full rebuild**: we rebuild the whole report from the General Ledger lines ourselves, and every row must match the screen.

---

## Phase 0 – Look first (read-only, about 1 hour)
- Open every screen under Finance > Transactions, Finance > Configuration and Reports. Write down which reports exist, their filters and their export buttons.
- Check the setup: base currency, open financial periods (Dec 2026), Service Accounts (which account each service posts to), Tax / Tax Detail (VAT 5%), Exchange Type and Rates.
- Take a **"before" snapshot** of every report for Dec 2026: Trial Balance, P&L, Balance Sheet, General Ledger, ageing, party balances. Save it to Excel.

## Phase 1 – Post a realistic month of business through the screens
Use small but realistic amounts, dated in the open period, with real-looking names (no "QA Auto"). Every line goes into the expected book.

| # | Business event | Screen | Expected entry (Dr / Cr) | Class tested |
|---|---|---|---|---|
| 0 | Partners put capital into the business (50,000 AED) | Journals | Dr 1110 Bank / Cr 3000 Share Capital | Equity |
| 1 | Hotel booking for agent, invoiced | Reservation → Agent Invoices | Dr 1200 Receivables / Cr 4100 Hotel Sales + Cr 2300 VAT | Asset, Revenue, Liability |
| 2 | Transfer + tour on same booking | Reservation → Agent Invoices | Dr 1200 / Cr 4110, 4120, 2300 | Revenue split per service |
| 3 | Agent pays in AED | Receipt Vouchers | Dr 1110 Bank / Cr 1200 | Asset ↔ Asset |
| 4 | Agent pays a USD booking (rate ≠ invoice rate) | Receipt Vouchers | Dr 1120 / Cr 1200, difference to 5900 Exchange Gain/Loss | FX |
| 5 | Agent deposit in advance | Receipt Vouchers | Dr 1110 / Cr 2200 Agent Deposits | Liability |
| 6 | Hotel supplier invoice | Supplier Invoices | Dr 5100 Hotel Costs + Dr 1400 Input VAT / Cr 2100 Payables | Expense, Liability |
| 7 | Supplier cost not yet invoiced | Payables Accrual | Dr 5110 / Cr 2110 Accrued Supplier Costs | Accrual |
| 8 | Pay the supplier | Payment Vouchers | Dr 2100 / Cr 1110 | Liability ↓ |
| 9 | Cash moved from bank to petty cash | Contra Vouchers | Dr 1010 / Cr 1110 | Asset ↔ Asset |
| 10 | Office rent, bank charges | Journals | Dr 6200, 6500 / Cr 1110 | Expense |
| 11 | Laptop bought + one month's depreciation | Journals | Dr 1500 / Cr 2100, then Dr 6600 / Cr 1590 | Fixed asset |
| 12 | Salary accrual | Journals | Dr 6100 / Cr 2400 | Liability |
| 13 | Cancellation with fee, refund to agent | Reservation cancel → Refund Payouts | Reverses 4100 sale, Cr 4210 fee, Dr 1200 / Cr 1110 refund | Reversal path |
| 14 | Monthly rent template | Recurring Journals | Template only, kept **inactive** (never run) | Setup only |
| 15 | Match bank lines | Bank Reconciliation | Match 3, 8, 9 to statement lines; **Finish only if you allow** | Recon |

On each screen we also check: required fields, totals, Dr = Cr before save, the voucher number series, view/print, audit history, and that a posted voucher cannot be edited.

## Phase 2 – Report checks (every value)
| Report | What must match |
|---|---|
| **Trial Balance** | Every account: opening + Dr − Cr = closing. Total Dr = total Cr. The before/after difference per account equals the expected book. |
| **General Ledger / Account Ledger** | Every line of ours appears once, with the right date, voucher no., narration, Dr/Cr and running balance. Closing = TB closing. |
| **Profit & Loss** | Revenue (41xx, 42xx), Direct Costs (51xx–53xx), Operating Expenses (59xx–69xx), each line and subtotal. Gross profit and net profit recomputed. |
| **Balance Sheet** | Assets (1xxx), Liabilities (2xxx), Equity (3xxx) line by line. **Assets = Liabilities + Equity + current-year profit**, and that profit = P&L net profit. |
| **Receivables / Ageing / Party balances / Party statement** | Per agent: invoices − receipts − refunds = balance. Ageing buckets add up to the balance. Total of all agents = account 1200. |
| **Payables / Supplier Statements** | Per supplier: invoices − payments = balance. Total = 2100. Accrual shows on 2110 only. |
| **Agent Wallet vs GL** | The agent deposit (event 5) shows the same in the wallet and on 2200. |
| **Reservation statement** | Booking invoice, receipt, cancellation and refund all tie together. |
| **VAT** | Output VAT on 2300 = 5% of the taxable sales. Input VAT on 1400 = 5% of supplier invoices. |
| **FX** | Event 4: the gain or loss on 5900 equals (receipt rate − invoice rate) × USD amount. |

Also, for every report:
- The **screen, the Excel/PDF export and the API** show the same numbers.
- **Filters** work: date range edges (1 Dec, 31 Dec, a day outside), branch, currency vs base AED.
- **Drill-down**: clicking an amount opens the right ledger lines.
- **Rounding**: no 0.01 gaps between the totals and the sum of the rows.


## UI / UX checks on every Finance screen and report (added 22 Dec, user asked)
- Labels, spelling, button names, column headers, menu names match the screen title.
- Layout at laptop (1366) and desktop (1920) size: nothing cut off, overlapping or hidden behind scroll.
- Forms: required-field marks, error messages (clear wording, next to the field), Dr = Cr warning, save/cancel behaviour, unsaved-change warning.
- Lists: search, sort, paging, filters, empty-state text, totals row.
- Formats: dates, currency symbols/codes, thousand separators, 2 decimals, negative amounts.
- Print / PDF / Excel: readable, same numbers as the screen, company name and period shown.
- Every UX problem goes to Jira with a screenshot, minor ones too.


## All reports on the Reports screen (added 22 Dec, user asked)
Every report listed under Reports (/reports) is in scope, not only the accounting ones (for example booking, sales, agent, supplier and operations reports). Each one gets the same checks: every value against our own figures (bookings, invoices, receipts made in Phase 1 plus a rebuild from the source screens), screen vs Excel/PDF export vs API, filters and UI/UX.

## Phase 3 – Report and Jira
- Output: an Excel workbook (expected book | screen value | difference, one tab per report) plus `reports/Accounts-Validation/RESULT.md`.
- Every mismatch, wrong label or screen that does not open is raised in Jira (KAN for screens, PAPI if the API is also wrong), minor ones too.

## Never done (safety rules)
Year-end, period close/reopen, revaluation posting, changes to Accounting Settings, touching existing vouchers, real e-mails.

## Questions for you before I start
1. **Keep or reverse?** ANSWERED 22 Dec: **keep them** in DMC's books (no reversal at the end).
2. **Fixed asset, salary and rent journals** ANSWERED 22 Dec: **yes, post them** (events 10–12).
3. **Bank Reconciliation "Finish"** ANSWERED 22 Dec: **click Finish** allowed.
4. **Equity** ANSWERED 22 Dec: **yes**, post one Share Capital entry (event 0 below).

Rough time: Phase 0 about 1 h, Phase 1 about 3–4 h (slow server), Phase 2 about 3 h.
