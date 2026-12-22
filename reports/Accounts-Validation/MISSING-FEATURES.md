# What is missing — accounting point of view (23 Dec 2026)

Found while running a real company's month on DMC (capital, rent, asset + depreciation, salaries, bookings in AED and USD, invoices, receipts, supplier bills, payment, cancellation with fee, refund, advance, bank reconciliation). These are gaps, not crashes. The real bugs are in Jira (see RESULT.md).

| # | Area | What is missing | Why an accountant needs it |
|---|------|-----------------|----------------------------|
| 1 | Invoicing | **One invoice line per service.** "To Invoice" makes one lump line "Services for reservation X" | Revenue by product (hotel / transfer / tour / visa) and the Service Accounts mapping only work per line |
| 2 | Invoicing / VAT | **VAT split from the booking price.** Bookings carry VAT, but invoices start with gross as net and no tax | 5% VAT must be declared on every taxable sale |
| 3 | Cancellations | **Cancellation fee income account.** The retained AED 400 of a cancelled booking stays in 4100 Hotel Sales; 4210 "Cancellation & Amendment Fees" exists but is never used | P&L shows sales that were really cancellation fees |
| 4 | Receivables | **Refund of a credit note** (only advances have "Refund") | An agent that paid in full and then cancelled must get money back without a manual journal |
| 5 | Advances | **Advances as a liability.** Agent advances sit in 1200 as a negative receivable; 2200 "Agent Deposits & Advances" is only used by the wallet | The Balance Sheet should show money held for agents as a liability, not net it off receivables |
| 6 | Balance Sheet | **Reclassify credit balances.** Agents with credit balances and suppliers with debit balances are netted inside the control accounts | IFRS presentation: receivables and payables must not be netted |
| 7 | FX | **Realised exchange gain/loss on settlement** is off ("Post realised differences on settlement: No"); "Revalue Currencies" exists on Financial Periods but was not run (not allowed on live books) | USD/GBP/SAR/INR receipts at a different rate should post 5900 Exchange Gain/Loss |
| 8 | Wallet | **Wallet opening balances not in the GL.** Agent wallets hold AED 99,265 (Corniche Corporate Travel), USD 15,000 (Muscat Gateway) and more, none of it in 2200 | Until "Opening Balances › Post Now" is done the Balance Sheet misses these liabilities (left for the owner: it posts other agents' money) |
| 9 | Chart of accounts | **No accounts for flights and insurance** (Service Accounts for Flight / Travel Insurance left empty); no "Package costs" account | Each product line needs its own revenue/cost pair |
| 10 | Bank | **Printable bank reconciliation statement** (book balance, uncleared cheques/deposits, statement balance) and a statement-line import that matches automatically | Month-end evidence for auditors |
| 11 | Bank | **Search, date filter and paging** on Bank Reconciliation (all ~300 lines on one page) | Real accounts have thousands of lines |
| 12 | Registers | **Cancelled documents** are hidden by default (switch "Show cancelled" shows them struck through) and the "Documents" tile still counts 22 | OK for daily use; the printed/Excel register for VAT audit should say whether cancelled documents are included |
| 13 | VAT | **Company TRN** isn't set ("No company tax registration number yet" on the registers and VAT Return); no FTA VAT 201 box layout (box 1 standard rated by emirate, box 9 recoverable…) | The VAT Return should match the FTA form |
| 14 | Fixed assets | **No fixed-asset register / automatic depreciation.** The laptop and its depreciation were manual journals | Asset list, useful life and monthly depreciation run |
| 15 | Payroll | **No payroll / salary posting**; salaries were a manual journal into 2400 | — |
| 16 | Year end | **Closing checklist**: accrual, revaluation, depreciation, bank recs per account, then period lock | The pieces exist on separate screens without a guided close |
| 17 | Profit per booking | **Cost from supplier invoices** isn't tagged to the booking (bug ACC-04), so margins show 100% | Profitability per booking/agent is a key DMC report |
| 18 | Accrual | **Accrual preview per booking with "exclude"** before posting; it would accrue every booking in the company at once | Lets the accountant leave out disputed items |
| 19 | P&L layout | **Gross profit line.** P&L lists Operating Expenses first, then Direct Costs, then only Net. A DMC P&L should read Revenue − Direct costs = **Gross profit**, then − Operating expenses = **Net profit** | Gross margin is the first number an owner of a DMC looks at |
| 20 | Balance Sheet | **"Liabilities" tile includes equity** (AED 94,496.52 = 44,496.52 liabilities + 50,000 share capital); the section is called "Liabilities and earnings". Should say "Liabilities & equity" | Reading the tile, the company seems to owe 94k |
| 21 | Account Ledger | **No period totals / closing line.** The ledger shows a running balance but no "Total debit / Total credit / Closing balance" row | Needed to tie the ledger to the Trial Balance at a glance |
