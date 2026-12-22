# Accounts screens + reports validation — RESULT (DMC, 22–23 Dec 2026)

Plan: [PLAN.md](PLAN.md) · Workbook: [Accounts-Validation-23Dec2026.xlsx](Accounts-Validation-23Dec2026.xlsx) (Summary, Our documents, one tab per report, Bugs, Setup changes, Missing features) · Missing features: [MISSING-FEATURES.md](MISSING-FEATURES.md) · Screens: [shots/](shots/)

## Verdict

**The reports are right. Some documents feeding them are wrong.**

- All 13 Finance reports agree with the ledger, checked three ways: **170 checks** rebuilding each report from the 342 raw journals, **236 values** found on the screen, in the Excel export and in the PDF export, and the Account Ledger line by line. **0 differences.**
- **20 of our 22 documents** post exactly what an accountant would post. The two that don't are bugs: VAT not calculated, and the Service Accounts mapping ignored.
- The problems are **upstream of the reports**: VAT is dropped when invoicing, product revenue all lands on Hotel Sales, supplier costs aren't tagged to the booking (100% margins), and an activity gets no supplier. So the reports are faithful to wrong inputs.
- **19 bugs raised**: KAN-341…357 (17) and PAPI-200, 201. Plus a list of 21 missing accounting features.

## What was done (all through the ERP screens, as a user)

| Event | Document | Accountant entry | System posted | Match |
|---|---|---|---|---|
| E0 Share capital | JV-2026-00305 | Dr 1110 / Cr 3000 50,000 | same | ✅ |
| E10a Office rent (cheque) | JV-2026-00306 | Dr 6200 / Cr 1110 12,500 | same | ✅ |
| E10b Bank charges | JV-2026-00307 | Dr 6500 / Cr 1110 52.50 | same | ✅ |
| E11a Dell laptop | JV-2026-00308 | Dr 1500 / Cr 1110 4,299 | same | ✅ |
| E11b Depreciation (31 Dec) | JV-2026-00309 | Dr 6600 / Cr 1590 119.42 | same | ✅ |
| E12 Salaries accrued (31 Dec) | JV-2026-00310 | Dr 6100 / Cr 2400 38,000 | same | ✅ |
| E9 Bank → petty cash | CV-2026-00001 | Dr 1010 / Cr 1110 2,000 | same | ✅ |
| E14 Recurring rent (paused) | Recurring #8 | no posting while paused | none posted | ✅ |
| Booking 000819 invoiced with VAT 5% chosen | INV-2026-00030 | Dr 1200 840 / Cr 4100 800 / Cr 2300 40 | Dr 1200 800 / Cr 4100 800 (no VAT) | ❌ KAN-342 |
| …cancelled | JV-2026-00312 | reversal | reversal | ✅ |
| E1 Re-issued 000819 | INV-2026-00031 | 840 / 800 / 40 | same | ✅ |
| E4 USD booking 000820 ($228.73 @3.6725) | INV-2026-00032 | Dr 1200 840.01 / Cr 4100 800.02 / Cr 2300 39.99 | same | ✅ |
| E13a Booking 000821 | INV-2026-00033 | 840 / 800 / 40 | same | ✅ |
| E3 Receipt AED 1,680 | RCT-2026-00002 | Dr 1110 / Cr 1200 | same | ✅ |
| E4b Receipt USD 228.73 | RCT-2026-00003 | Dr 1120 / Cr 1200 840.01 | same | ✅ |
| E6 Hotel bill 000819 | PI-2026-00008 | Dr 5100 800 / Dr 1400 40 / Cr 2100 840 | same (but no booking tag, KAN-344) | ✅ |
| E6b Hotel bill 000820 USD | PI-2026-00009 | Dr 5100 800.02 / Dr 1400 39.99 / Cr 2100 840.01 | same | ✅ |
| E8 Pay hotel | PAY-2026-00001 | Dr 2100 / Cr 1110 840 | same | ✅ |
| E13 Cancel 000821, 1 night fee | CN-2026-00014 | Dr 4100 400 / Dr 2300 20 / Cr 1200 420 | same | ✅ |
| E13b Refund credit to agent | JV-2026-00322 | Dr 1200 / Cr 1110 420 | same (manual journal, KAN-348) | ✅ |
| E13c Hotel cancellation charge | PI-2026-00010 | Dr 5100 400 / Dr 1400 20 / Cr 2100 420 | same (keyed by hand, KAN-347) | ✅ |
| E5 Agent advance AED 2,000 | RCT-2026-00004 | Dr 1110 / Cr 1200 (system design) | same | ✅ |
| E16 City tour add-on 000819 | INV-2026-00034 | Dr 1200 199.50 / **Cr 4120** 190 / Cr 2300 9.50 | Cr **4100** 190 | ❌ KAN-343 |
| E15 Bank reconciliation | Statement 1 | 9 lines, AED 33,568.50, difference 0 | Finished | ✅ |

Not posted on purpose: **Payables Accrual** (31 Dec would accrue other people's bookings 000454/463/689/824…, and the month hasn't ended), **Wallet opening balances** (AED 99,265 and others belong to other agents), year-end, revaluation, settings.

## Report checks (01 Jan – 31 Dec 2026)

| Report | Rebuilt from journals | Screen | Excel | PDF | Notes |
|---|---|---|---|---|---|
| Trial Balance | 78 ✅ | 77 ✅ | ✅ | ✅ | Dr = Cr = 372,822.73, 25 accounts |
| Profit & Loss | 15 ✅ | 15 ✅ | ✅ | ✅ | Revenue 47,352.74, expenses 61,017.21, net loss 13,664.47. No Gross Profit line |
| Balance Sheet | 4 ✅ | 17 ✅ | ✅ | ✅ | Assets 80,832.05 = Liab+Equity 94,496.52 − loss 13,664.47. "Liabilities" tile includes equity (KAN-357) |
| Account Ledger | 1110 / 1200 / 4100 / 2300 every line ✅ | ✅ | — | — | Running balance = rebuilt closing |
| Agent Balances | 12 ✅ | 12 ✅ | ✅ | ✅ | Agrees with 1200 = 27,608.28; buckets add up |
| Supplier Balances | 12 ✅ | 12 ✅ | ✅ | ✅ | Agrees with 2100 = 6,387.03 |
| Profitability | 3 ✅ | 3 ✅ | ✅ | ✅ | Everything "Not tagged" (no cost centres used) |
| Day Book | 3 ✅ | 9 ✅ | ✅ | ✅ | Every entry's lines = its journal |
| Cash & Bank Book | 27 ✅ | 27 ✅ | ✅ | ✅ | "Not cleared" is a count (KAN-356) |
| Sales Register | ✅ | 25 ✅ | ✅ | ✅ | Cancelled docs hidden unless "Show cancelled" (shown struck through) |
| Purchase Register | 4 ✅ | 13 ✅ | ✅ | ✅ | |
| VAT Return | 5 ✅ | 5 ✅ | ✅ | ✅ | Output 109.49 − input 99.99 = **9.50 payable**, = ledger 2300/1400. Correct, but understated by the VAT that invoices dropped (KAN-341/342). Company TRN not set |
| Profit per Booking | by posting date ✅ | 21 ✅ | ✅ | ✅ | Matches GL, but our bookings show **100% margin** because supplier bills aren't tagged (KAN-344) |

## Bugs raised (Jira, assigned to Sahil)

| Key | Pri | Bug |
|---|---|---|
| KAN-341 | High | Invoice prefill puts VAT-inclusive booking price as Net with Tax None → VAT lost (agent + supplier) |
| KAN-342 / PAPI-200 | High | Choosing UAE VAT 5% doesn't calculate tax; server accepts tax code with 0 tax (INV-2026-00030) |
| KAN-343 | High | Agent invoice ignores Service Accounts (one lump line) → tour posted to Hotel Sales |
| KAN-344 / PAPI-201 | High | Supplier invoice from To Be Invoiced not linked to booking → Profit per Booking cost 0 |
| KAN-345 | High | Activity added from reservation Product Search saved with no supplier → cost never billable |
| KAN-346 | Medium | Supplier To Be Invoiced lists Pending services (agent side fixed in KAN-237) |
| KAN-347 | Medium | Hotel cancellation charge not offered in supplier To Be Invoiced |
| KAN-348 | Medium | Credit note can't be refunded to the agent (only advances have Refund) |
| KAN-351 | Medium | Lists cut document numbers/status ("PI-2026-00…", "Pos…", "Cancel…", "CN-2026-0000…") |
| KAN-349 | Low | Bank Reconciliation: Finish without confirmation; no search/paging over ~300 lines |
| KAN-350 | Low | "Add 1 Lines" |
| KAN-352 | Low | Invoice detail dates in ISO format |
| KAN-353 | Low | Receivables: "Last receipt" shown but receipts list empty |
| KAN-354 | Low | Financial Periods shows "Create 2026" when 2026 exists |
| KAN-355 | Low | Floating footer covers table rows |
| KAN-356 | Low | Cash & Bank Book "Not cleared" is a count among money columns |
| KAN-357 | Low | Balance Sheet "Liabilities" tile includes equity |

Possible regression for the owner to look at (not raised): the City Tour was added at **sell = cost AED 199.50**, as in KAN-194 ("excursions sold at cost", Complete). I left it alone so I don't reopen a ticket without asking.

## Setup I filled in (it was empty; user OK "if something is empty then create the data")

- **Realization modes**: ENBD-AED-TT, ENBD-AED-CHQ (1110), ENBD-USD-TT (1120), PC-DXB (1010)
- **Recon account**: "Emirates NBD current - AED" (GL 1110, charges 6500)
- **Agent Wallet vs GL**: deposit 2200, receipts bank 1110, adjustment 4900, go-live 23 Dec 2026. Opening balances **not** posted
- **Service Accounts**: hotel 5100/4100, transfers & car 5110/4110, excursions/cruise/restaurant 5120/4120, visa 5130/4130, package revenue 4140. Flight and insurance are empty because the chart has no accounts for them
- Hotel product access switched on for agent Horizon Global Travels (819); recurring rent journal #8 (paused)

## Notes

- Other sessions created bookings on DMC during the run (000822–000826), so I compared reports with a **full rebuild** rather than before/after differences.
- Scripts are in `scripts/accounts-validation/`. Outputs go to `scratch/acct22/` (not committed: they contain DMC ledger dumps).
