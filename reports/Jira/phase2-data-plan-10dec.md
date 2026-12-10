# Phase 2 – realistic data to create in DMC (waiting for your OK)

Nothing below is created yet. Every record uses DMC's real contracts, agents and prices.

## A. ERP booking – Corniche Corporate Travel LLC (AED)
"Al Mansoori family - Rove Downtown weekend", Mr Khalid and Mrs Noura Al Mansoori, 2 adults.
Rove Downtown, 18–20 Dec 2026, from contract 182. Check-in is 8 days away, inside the contract's 50 % cancellation band.
1. Add the hotel from Product Search with "Add to Itinerary": KAN-216 (cost), KAN-208 (grid and photo), KAN-227 (refund wording).
2. Add a manual line "Meet & greet at DXB arrivals", AED 150: KAN-218.
3. Change the hotel to 18–21 Dec: KAN-220.
4. Confirm, post the agent invoice, then record a part receipt of AED 1,000 by bank transfer.
5. Try a receipt larger than the balance: KAN-214. **If the bug is still there, the overpayment is saved in the real books, and I would void it straight away.**
6. Cancel the hotel inside the 50 % band. This checks KAN-226 (charge), KAN-222 (credit note), KAN-228 (credit-note number), KAN-231 (PDFs) and KAN-223 (refund in the audit).
7. Refund the rest to the agent, and try refund and supplier-payment amounts over the limit: KAN-224. **Same risk as step 5.**

## B. B2B portal booking – agent Sahil Chauhan (signed in as dmc / Sahil)
"Fernandes couple - Atlantis February", Mr Daniel and Mrs Maria Fernandes.
Atlantis The Palm, 5–8 Feb 2027, from contract 180.
1. Book on the portal: KAN-233 (cost vs sell in the ERP), PB2B-21 (dates), KAN-199 (look-to-book ratio).
2. Send two amendment requests from the portal ("late check-out", "add airport transfer"). In the ERP, answer one with Send Quote and the other with Reject: KAN-234.
3. Markup page: try −10 % and 1001 %: PB2B-31. If one is accepted, I put the old value back at once.
4. At the end, the booking is kept (realistic) or cancelled, as you prefer.

## C. Pricing access – KAN-204
New restriction group "Sales Executive – Sell only": Show Sell on; Show Cost, Edit Cost and Edit Sell off.
New user "Fatima Khan", Sales Executive.
**You** set her password and sign in as her; I can't type passwords.

## D. Optional – KAN-73
New supplier "Al Bahar Yacht Charters LLC" (AED + USD) with an approved USD contract. Then remove USD and check that the contract becomes Provisional. This leaves a Provisional contract behind. You can skip this one.

## No data needed
- KAN-221: Desert Falcon's transfer contracts (183, 185) exist, but search finds no transfer. I'll check why, looking only.
- KAN-166: two-step sign-in needs your phone.
