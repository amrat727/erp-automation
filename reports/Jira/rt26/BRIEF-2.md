# Retest round 2, 26 Dec 2026: tickets the owner has now answered

Read `reports/Jira/rt26/BRIEF.md` first. All its rules still hold, except where this file gives an owner OK for a specific change on DMC.
Earlier notes on each ticket are in `reports/Jira/rt26/result-*.json` (search for the key). Read the ticket and its comments as BRIEF.md says.

Output: `reports/Jira/rt26/result-<GROUP>.json`, using the same schema as BRIEF.md. List every change in `dataTouched`, with the value before and its final state.
Only ONE helper changes a given global setting. Restore every temporary change as soon as the check is done, even if the check fails.

## Group G: price rules (owner OK given 26 Dec)
1. **KAN-247** (owner: "do it"). In Accounts > Price rules (or wherever the ERP keeps markup / commercial pricing rules), add **+10% on hotels for agent Sahil Chauhan** only.
   - On the B2B portal (session `../b2b-automation/playwright/.auth/b2b.json`, agent Sahil Chauhan), search Dubai 10-11 Feb 2027, 2 adults.
   - The Creekside Heritage Hotel Heritage Classic Room BB (non-refundable, contract 196) should now cost about AED 462 instead of 420. Book it with a realistic guest name.
   - Cancel the booking with the 100% charge.
   - In the ERP reservation, the cancellation charge line should show **sell 462 / cost 420**.
   - Then DELETE the rule. Make sure the booking ends Cancelled.
2. **KAN-194** (owner chose "margin comes from price rules only"). Add a rule of **+15% on excursions / activities for all agents**.
   - In ERP Product Search as agent Arabian Gulf Holidays LLC > Activity > Dubai, 13 Jan 2027, 2 adults, Dubai City Tour should now show cost 199.50 and sell about 229.43, with a margin above 0.
   - Also look at the same tour on the B2B portal.
   - Then DELETE the rule. The owner has not said which permanent rule to keep, so leave none.
   - Verdict `fixed` if the rule's markup shows up correctly in the ERP and on the portal.

## Group H: finance + quote (owner OK given 26 Dec)
3. **KAN-348** (owner chose A). Make one NEW small realistic booking: for example a Dubai City Tour for agent Arabian Gulf Holidays LLC, with a realistic lead guest name and a date in Jan-Feb 2027.
   - Raise and post its agent invoice, and receive payment for it (a receipt) in the normal way.
   - Cancel the booking so that a credit note is created.
   - In Finance > Receivables, use **Refund** on that unapplied credit note.
   - Check what happens: the refund document, the GL/journal, the agent balance, and that the credit note is no longer open.
   - Note every document number (reservation, INV, RCT, CN, refund JV). Make no real e-mails.
4. **KAN-208** (owner: "you can edit the quote"). On QT-000230 > Itinerary (Grid):
   - Add a Hotel / Dubai / Bastakiya Courtyard room line.
   - Edit its Cost and Sell cells, use Re-price All, and check that the totals (Total Cost / Margin / Total Sell) update.
   - Delete the line again.
   - Check the quote is back to how it was, apart from going to Draft, which the owner accepts. Note the status before and after.

## Group I: global settings + chauffeur (owner OK given 26 Dec)
5. **KAN-251** (owner: OK). Under System > Configurations > Search limits, set **Hotel adults per room** from 10 to **3**. Then check:
   - The ERP hotel search / Product Search guest stepper stops at 3.
   - On the B2B portal, Hotels > Rooms & guests stops at 3 adults and the note reads "Up to 3 adults …".
   - Set it back to **10** at once, keeping it changed for about 5 minutes at most.
   - Confirm the screen shows 10 again.
6. **PB2B-100** (owner: yes). In ERP Company DMC > Payment Settings, switch Online payments ON with gateway Razorpay. Also switch on wallet, top-up and pay balance online if the ticket needs them; read the ticket first.
   - On the portal, check the checkout offers "Pay online (Razorpay)", Settle enables Pay Online, and Wallet shows Top-up. Do NOT make any payment.
   - Switch everything back to how it was: all OFF, allowedGateways [Razorpay], as recorded on 23 Dec. Keep it ON for about 10 minutes at most.
7. **PB2B-45** (owner chose B: "change contract 186 yourself"). In ERP Contracts > contract 186 (Full Day Car with Driver, Dubai), change the rate basis to **"Per vehicle per day"**, as Sahil's last comment says.
   - Note the old value. This change is the fix, so keep it.
   - On the portal, Chauffeur > Dubai: compare prices for 4 h, 10 h and 12 h, and any day options, and see whether the price now follows the basis.
   - Still open with the owner: whether multi-day hire should be possible. Just report what the form offers.
