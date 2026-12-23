# Quote module: end-to-end validation plan (DMC, 23 Dec 2026)

Done as a real sales user through the ERP screens, and checked in the B2B portal where the agent sees quotes. The API is used only to confirm what a screen showed. Records are realistic and kept. Nothing is confirmed with a supplier or invoiced. No mail can reach a real person: the company mailbox is broken, and contacts use @example.invalid.

## Quotes to build

| # | Agent | Trip | Covers |
|---|---|---|---|
| Q1 | Arabian Gulf Holidays LLC | Sharma family, Dubai 5 nights, 18–23 Apr 2027, 2 adults + 2 children (5 and 11) | Add Quote form; hotel family room + airport transfer + desert safari + city tour; child prices vs contract; agent markup; Edit Markup; line price edit / discount; Re-price all; Pricing maths; versions; follow-ups; Publish; status changes; Document PDF vs screen; Convert to Reservation and check what is carried over |
| Q2 | Thames & Dunes Travel Ltd (UK) | Okafor-style couple trip in **GBP**, 2 adults, 3 nights | Currency + exchange type: AED contract → GBP sell at the day's rate; totals in GBP; PDF in GBP |
| Q3 | Corniche Corporate Travel LLC | Corporate incentive group, 2 configurations (12 pax + 1 escort, 20 pax + 2 escorts + 1 guide) | Configurations, escorts / FOC, per-configuration price |
| Q4 | Copy of Q1 | — | Copy quote, edit, then Cancel and deactivate (Active switch) |

## Checks
1. **Add Quote form:** required fields, agent list (no Blocked / On-hold agents), currency locked until an agent is chosen, past date, 0 pax, long name.
2. **Prices:** every line's cost = contract rate (with promotion); sell = cost + agent markup; tax; margin = sell − cost; totals and the "Complete breakup" add up.
3. **Edits:** a change after Publish moves the quote back to Draft / Re-quoted (known KAN-289). Versions keep the old proposal.
4. **Statuses:** Draft → Published → Quoted / Accepted / Cancelled; Convert to Reservation; Copy; Active switch.
5. **Documents:** Print / PDF matches the screen (services, dates, meal plan, prices, totals, currency); Preview.
6. **List:** quick filters (Quoted today, Last 7 / 30 days, Follow-up due), column search, Columns, Audit History; dashboard quote figures.
7. **Agent portal:** Quotations page shows the agent's quotes, with the right status and prices.
8. **UI / UX:** messages, widths at 1366 / 1920.

Known quote bugs, not raised again: KAN-288…294, KAN-107, KAN-362…364 / 368 / 370 / 371 (enquiry run).
