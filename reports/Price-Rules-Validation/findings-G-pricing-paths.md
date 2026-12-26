# Findings G: do the ERP back-office pricing paths apply Price Rules? (27 Dec 2026)

Company DMC, API https://pilottest.runasp.net. Read-only check: nothing was created, changed or deleted.
Rules in force: id 21 HTL-BLT-10 (+10%, agent 832 Blue Lagoon Travels, USD, hotel) and id 14 HTL-AGH-10 (+10%, agent 807 Arabian Gulf Holidays, AED, hotel). Travel 27 Dec 2026 - 31 Dec 2027.
Test item: Bastakiya Courtyard Hotel (supplier 547), Courtyard Room (supplierProductId 223, contract 217 "BCHDXB-2627"), 10 Feb 2027, 1 night, 2 adults, Double room.

## Results

| # | Path | Agent | Currency | Net / cost | Sell | Margin | Applies rule? |
|---|------|-------|----------|-----------|------|--------|---------------|
| 1 | POST /hotel/search forQuote:true - Courtyard RO | 807 | AED | 420 | 420 | 0 | **NO** |
| 1 | POST /hotel/search forQuote:true - Courtyard BB | 807 | AED | 546 | 546 | 0 | **NO** |
| 1 | POST /hotel/search forQuote:true - Courtyard RO | 832 | USD | 114.36 | 114.36 | 0 | **NO** (B2B shows 125.80 = 114.36 x 1.10) |
| 1 | POST /hotel/search forQuote:true - Courtyard BB | 832 | USD | 148.67 | 148.67 | 0 | **NO** |
| ref | POST /hotel/search forQuote:false (earlier, KAN-492) | 807 | AED | 420 | 420 | 0 | NO |
| 2 | POST /contracted/price - Courtyard Double RO | 807 | AED | 420.00 | 462.00 | agentMarkup 42.00 | **YES** (+10%) |
| 2 | POST /contracted/price - Courtyard Double RO | 832 | AED (contract currency) | 420.00 | 462.00 | agentMarkup 42.00 | **YES** (+10%) |
| 2 | POST /contracted/price - Courtyard Double BB | 807 | AED | 546.00 | 600.60 | agentMarkup 54.60 | **YES** (+10%) |
| 2 | POST /contracted/price - Courtyard Double BB | 832 | AED (contract currency) | 546.00 | 600.60 | agentMarkup 54.60 | **YES** (+10%) |
| 3 | POST /activity/search (control, no activity rule) | 807 | AED | e.g. 274.05 / 226.80 / 333.90 | same | 0 | n/a - equal as expected (14 rows, all margin 0) |

Notes
- /contracted/price returns in the contract currency (AED) even for USD agent 832; it has no currency parameter. Tax 20.00 (RO) / 26.00 (BB) shown separately. Note in response: Early Bird 10% promo not applied (needs 2+ nights) - correct.
- A first /contracted/price try without roomTypeId picked the Single room and returned "sleeps at most 1 adults" (NoRate) - not a bug, wrong input; re-run with roomTypeId 49 Double.
- The search paths (hotel forQuote true and false) return the same raw net for every agent, so a quote/reservation line built from Product Search carries cost = sell, margin 0, while a line priced through /contracted/price (the itinerary "add contracted service" pricer) gets the +10%.

## Other pricing-preview endpoints in swagger (NOT called)

| Endpoint | Why not called |
|----------|----------------|
| POST /quotes/{quoteId}/itinerary/contracted/rates, POST /reservations/{id}/itinerary/contracted/rates | Need an existing quote/reservation id; swagger has no summary saying it does not save. |
| POST /quotes/{id}/itinerary/contracted/reprice, /reservations/{id}/.../reprice | Reprice = changes existing lines. |
| POST /contracted/grid/services (GridServiceQueryDto, has owner/ownerId) | Looks like a read-only query but swagger has no summary; also the 12-call search budget was used up. Good next candidate. |
| POST /suppliers/{id}/service-types/{id}/rate-quote (RateQuoteRequestDto, has agentId) | No summary; unclear if it logs/saves. |
| POST /contracted/packages/{id}/preview | Package pricing, not hotel; no summary. |
| POST /quotes/{quoteId}/preview (CustomerPayments) | Needs existing quote; payment-related. |
| GET /operations/bulk/reprice/preview | GET (safe) but works on existing reservations' reprice, not a new-price preview; not needed for this question. |

## Calls made (12 search/price calls total)
- /contracted/price x 9 (5 with wrong Single room, 4 valid), /hotel/search x 2, /activity/search x 1.
- Read-only GETs: /suppliers/547/products, /contracted/products/223/options?date=2027-02-10.
- Scripts and raw output: scratch/pr27/q/run.mjs, scratch/pr27/q/out-cp.json, out-hs.json, out-act.json.
