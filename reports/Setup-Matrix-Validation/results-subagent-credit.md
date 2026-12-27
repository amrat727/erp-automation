# Sub-agent credit limit: result (27 Dec 2026)

**Why:** the user explained these rules on the 27 Dec voice call.
- A main agent shares part of its own credit limit with a sub-agent. With a limit of 1,000 it can give 100 or 500, never more than its own limit.
- Giving the share doesn't block the main agent's credit. The main agent can still book as normal.
- The sub-agent can book up to its share **in total**, for example 100 five times. A share of 500 doesn't allow 500 per booking.
- If the main agent has used up its credit, the sub-agent can't book, even with its own share unused.
- Every sub-agent booking comes off the main agent's credit. The main agent's accounts and invoices must show it correctly.

**Data:**
- Main agent: Arabian Gulf Holidays LLC (AG-00807). Its credit limit was set to 6,816.18 in the ERP so that exactly AED 1,000 was available (5,816.18 is on old invoices; see KAN-530).
- Sub-agent: Testing (amrattest).
- Hotel: Al Ras Heritage Inn, 1-14 Apr 2027, no markups or price rules. Superior is 100 a night, Deluxe 150.
- The user signed in to the pane as each agent; I typed no passwords. The ERP side was run through the screens.

| # | Scenario | Expected | Actual | Result | Jira |
|---|---|---|---|---|---|
| S1 | Arabian gives the sub-agent 500 | saves | "Credit available AED 500.00" | PASS | – |
| S2 | Arabian gives more than its own limit: 7,000 (limit 6,816.18, 1,000 available), then 50,000 | refused | both saved, no message | **FAIL** | **PB2B-121** |
| S3 | Arabian's credit after giving 500 | unchanged | still 1,000 | PASS | – |
| A1/A2 | Arabian books 000868 (100) and 000869 (600) | credit −700 | 1,000 → 300 | PASS | – |
| S6 | Sub-agent books 200 (000870) while Arabian has 300 | allowed | booked; Arabian 300 → 100 | PASS | – |
| S7a | Sub-agent books 300 (own 300 left, Arabian 100) | refused | refused after Pay: "This booking can't be paid from your account right now. Ask your agent to top up their account." The page still said "Available AED 300.00" | PASS (block). **FAIL** (UX) | **PB2B-122** |
| – | Sub-agent books 100 (000871) | allowed | booked; Arabian 100 → 0 | PASS | – |
| S7b | Sub-agent books 100 with Arabian at 0 (own 200 left) | refused | refused the same way; page said "Available AED 200.00" | PASS (block). **FAIL** (UX) | PB2B-122 |
| – | 000869 cancelled in the ERP | Arabian +600 | 0 → 600 | PASS | – |
| S5a | Sub-agent books 300 with own 200 left | refused | "Short by AED 100.00 — ask your agent for a higher limit", button disabled | PASS | – |
| S4 | Sub-agent books 200 (000872): total 200 + 100 + 200 = 500 | allowed | booked; My Wallet "AED 500.00 used of AED 500.00" | PASS | – |
| S5b | Sub-agent books 100 more (own 0 left, Arabian 400) | refused | "Available AED 0.00 · Short by AED 100.00", disabled | PASS | – |
| S8a | Sub-agent bookings come off Arabian's credit | yes | used 5,816.18 → 6,416.18 (= +100 +200 +100 +200); portal "To settle AED 600" | PASS | – |
| S8b | ERP ledger | each charge labelled | "Booking charge Sub-agent Testing: … chk_113/115/118" at Arabian's amount | PASS | – |
| S8c | ERP invoice for a sub-agent booking | billed to the parent | To Invoice > Raise Invoice 000870: Arabian Gulf, AED 200, due 26 Jan 2027, posted unchanged as **INV-2026-00038**; credit not counted twice; portal Bookings on Credit shows INV-2026-00038 | PASS; no sub-agent on the invoice | KAN-528 (comment) |
| S8d | Arabian portal Statement | booking number on every line | sub-agent lines "Booking —" | FAIL (low) | **PB2B-123** |
| S8e | Arabian portal Transactions | Arabian's amount | old sub-agent booking 000866 shown at 242 (sub-agent's price); Statement says 220 | FAIL | PB2B-114 (comment) |
| S8f | Sub-agent My Wallet | booking number on lines | hotel name only | FAIL (low) | PB2B-123 |
| S8g | Arabian credit vs what it owes | equal | credit counts 5,816.18 on unpaid invoices; Receivables/Agent Balances say 4,556.18. INV-31 and INV-33 (1,260), paid by RCT-2026-00002, still block credit | **FAIL** | **KAN-530** |
| – | Checkout after a blocked payment | fresh checkout | opened on the old Deluxe 300 payment step with "Pay now 200" | FAIL | **PB2B-124** |

**Summary:** the credit rules work. A sub-agent is held to both its own share and what its parent has left, and every sub-agent booking comes off the parent's credit. The problems are:
- No upper check when the share is set (PB2B-121).
- The sub-agent is shown the wrong "Available" figure (PB2B-122).
- The checkout gets confused after a blocked payment (PB2B-124).
- Booking numbers are missing from the credit lines (PB2B-123).
- Paid invoices keep blocking credit (KAN-530).

Accounting snapshots (ERP screens + API) are in `scratch/mx27/sa/BASE.json` and `AFTER1.json`, taken with `scripts/setup-matrix/sa-acct-read.mjs`.

## Clean-up
- **Bookings, all cancelled in the ERP back office** (refund 100%, charge 0):
  - 000868 (100), 000869 (600), 000870 (200), 000871 (100), 000872 (200)
  - The blocked checkouts made no reservations.
- **Cancelling invoiced 000870** raised credit note **CN-2026-00016** automatically. It fully credits INV-2026-00038, so nothing is left owing. PASS.
- **Arabian (AG-00807)** credit limit is back to **10,000**: used 5,816.18, available 4,183.82, same as before the run.
- **Sub-agent Testing** credit limit is back to 0 ("No credit line"), as it was before.
- No markups, price rules or promotions were changed for this run.

**Jira from this run:**
- New: PB2B-121 (High), PB2B-122, PB2B-123, PB2B-124, KAN-530 (High)
- Comments added: PB2B-114, KAN-528
