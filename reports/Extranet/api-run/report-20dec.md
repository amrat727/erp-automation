# Extranet API run – 20 Dec 2026

**Suite:** tests/api/extranet/extranet-api.spec.ts (68 tests, as Arabian Oryx DXB-143, writes on).
**Result:** 52 passed, 15 failed, 1 skipped. Every failure is a Jira bug. Raw log: list.txt (token redacted).

## New bugs
| Key | P | Finding |
|---|---|---|
| PEXT-16 | High | Invoice API accepts any currency (USD, INR, "XYZ") and no invoice date (stored 0001-01-01) |
| PEXT-17 | Medium | Non-PDF file renamed .pdf is stored as the invoice document |
| PEXT-18 | Low | Change request with a section / field that doesn't exist is accepted |
| PEXT-19 | Low | Header X-Powered-By: ASP.NET on every answer |
| PEXT-6 (comment) | – | OCR is faked in the browser; there is no scan endpoint on the server |

## Known bugs confirmed through the API
PEXT-1/14/15 (editor services 502), PEXT-3 (country null), PEXT-7 (second invoice for same booking and amount 80.00 vs 73.25 accepted), PEXT-8 (phone "abc" accepted), PEXT-11 (On Request line not sent), KAN-325 (guest = reservation name).

## Passed (security highlights)
- Company lookup leaks nothing; odd codes give 400/404.
- Token carries no password and lasts about 2 h. No, broken, altered, alg-none and forged-supplier tokens are all refused (401).
- An unknown supplier code gets the same answer as a wrong password.
- Only own records: contract ids 1–400 and allotment / promotion ids 1–300 return only contract 231. Other suppliers' invoice files (ids 1–40) are refused, other vouchers are not found, and a foreign redeem item id is refused.
- `?supplierId=` / `companyId` in the query is ignored. **/auth/switch to W Abu Dhabi is refused.**
- ERP and Extranet tokens can't be swapped. CORS is closed. No stack traces. Broken JSON gives 400. Speed under 1 s. Parallel calls are consistent.
- Invoices: duplicate number (also lower case / trailing space) 409; no number, spaces, 0, negative, "abc", negative tax, due before date and future date all refused; .docx and 11 MB refused; the uploaded file comes back identical.
- Redemption: lookups work (ref, confirmation no., lower case, spaces); cancelled and future vouchers can't be redeemed; **000816 redeemed once** (Omar Haddad, 14:05 UTC); the second redeem is refused (409) and it shows in the ERP; odd codes return nothing.

## Records created on Arabian Oryx (548)
- Invoice submissions 5–14: all **Rejected** in the ERP ("Sent during portal testing – not payable").
- Change requests 4–6, closed. Request 4 (evening line) was meant to be Done but shows **Declined**; requests 5 (phone "abc") and 6 (unknown section) were meant to be Declined but show **Done**. The ERP codes are 1 = Done, 2 = Declined, and a closed request can't be answered again. The notes are correct and no supplier data changed.
- Redemption of voucher 000816 (real; the guests board tonight).

## Not run in this suite
A10/A11 (needs ERP supplier changes during the run; done by hand: PEXT-10 and PEXT-12). Contract, allotment and promotion add / edit / approve and the server-side rights checks are blocked by PEXT-1/14/15. J1/J2 module switches were done on screen earlier (pass).
