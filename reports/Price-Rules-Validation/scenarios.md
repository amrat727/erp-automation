# Price Rules (Finance > Configuration) - full validation plan

Written 26 Dec 2026. Runs on DMC **after helper G of the 26 Dec retest is finished**, and only once rule 13 "EXC-ALL-15" is gone.

## Safety (DMC has real agents)
- Every rule I create applies to **one of our own agents only**:
  - Arabian Gulf Holidays LLC (AED)
  - Horizon Global Travels Pvt Ltd (USD)
  - Blue Lagoon Travels Pvt Ltd AG-00832 (USD, B2B through Sahil's "Work as Another Agent")
- No rule is ever left on "all agents", so real agents' prices never change.
- Realistic codes and names, for example `HTL-AGH-10` "Hotels +10% - Arabian Gulf Holidays".
- Every rule is deleted at the end, and the list must look as it did before (empty).
- Bookings are realistic (real guest names, Jan-Mar 2027) and are cancelled afterwards. No real e-mails.
- Everything is done through the screens, the way a user works. The API is used only to read values back and confirm them.

## A. Screen basics (no save)
1. The list opens. Columns, empty state, search / filter, paging.
2. Add Price Rule opens. Every field gets a label, and its tooltip (i) is read.
3. An empty Save shows the required fields.
4. Cancel saves nothing.

## B. Create / edit / delete
5. Create a hotel markup of +10% for Arabian Gulf Holidays. It appears in the list with the right values.
6. Open it again: every value is the same as what was typed.
7. Edit the value 10% -> 12% and save. The list and the detail show 12%.
8. Switch it off, then back on.
9. Delete it. A confirmation is asked, and it disappears from the list.
10. Audit History records Created / Updated / Deactivated / Deleted, with who and when (23 Dec showed 0 entries).

## C. Bad input (each must be refused)
11. Negative markup, 0, 1,000% and 1,000,000.
12. "To" date before "From" date; validity entirely in the past.
13. Two validity periods that overlap inside one rule.
14. Sale From after Sale To.
15. Min amount greater than max amount; negative amounts.
16. A duplicate Code.
17. Code / name of 300 characters; HTML / script in the name.
18. Star rating 9; an unknown currency.

## D. Does the rule really change the price? (Product Search in the ERP, and the B2B portal)
19. Percent markup on hotels: Bastakiya Courtyard for our agent shows sell = cost + 10%. Another agent still sees the old price.
20. Fixed-amount markup (for example AED 50 per booking or per night, whichever the screen offers).
21. Type = Commission (the other choice next to Markup): what happens to sell, cost and the agent's commission.
22. Rounding options (None / Up / Down): check the rounded sell.
23. Product = activities: Dubai City Tour for our agent shows cost 199.50 and sell 199.50 + markup.
24. Transfers and visas, if the product list offers them.
25. Filter by supplier, supplier product, meal plan, star rating and destination city: only matching products change.
26. Filter by market / nationality / agent tier: only matching searches change.
27. Validity: a stay inside the period gets the markup; a stay outside it does not.
28. Sale From / Sale To: a booking made today, outside the sale window, gets no markup.
29. Min / max amount (tooltip: the least / most a percentage adds): a cheap item gets the floor, an expensive one gets the cap.
30. Currency: the rule in AED, our USD agent searches; the markup is converted right (or the rule is skipped, as the screen says).
31. Switched-off rule: no markup.

## E. Several rules at once
32. Two matching rules with different priority: the right one wins (or they add up, whichever the tooltip says). Note it as a question if nothing explains it.
33. An agent-specific rule against an everyone rule (the everyone rule is limited to our 3 agents by market, so nobody real is hit).
34. Two rules with the same priority: is that refused or warned?

## F. Simulate
35. The screen's Simulate (or the API simulate endpoint): the answer equals the real Product Search price for the same agent, date and product.
36. Simulate with an agent / date / product where no rule applies: the price is unchanged.

## G. Into the booking and finance
37. Book the marked-up hotel for Arabian Gulf Holidays (ERP) and Blue Lagoon (B2B). The reservation line shows cost and sell, margin = markup.
38. Quote: the same rule applies in a new quote line, and the quote's reprice keeps the markup.
39. Edit the rule after booking: the existing booking keeps its price, and reprice uses the new one.
40. Agent invoice amount = sell. Profit per Booking report shows margin = markup.
41. Cancel with charge (the KAN-247 case): the charge line keeps sell / cost apart.

## H. Roles, look and docs
42. View-only "Group" user (if you sign in for it): can see Price Rules but not add / edit / delete, on screen and through the API (PAPI-186 says Edit/Delete rights are not checked).
43. UI / UX: layout, table fits its card, date pickers, dropdown search, error texts readable.
44. Tooltips on every field: wrong or missing ones go into the report.
45. Missing fields: anything a DMC would need (for example a per-pax or per-night choice, child prices, B2C) is listed for you, not raised in Jira.

## Output
- Bugs raised in Jira (KAN for screens, PAPI for API-only, PB2B for the portal), every bug raised, minor ones too.
- Report: reports/Price-Rules-Validation/RESULT.md, with screenshots in shots/.
- Records list (rules, bookings, quotes) and proof that everything was cleaned up.
