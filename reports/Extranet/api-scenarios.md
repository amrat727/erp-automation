# Extranet API – test scenarios (draft for OK)

**API:** https://extranet.runasp.net (Supplier portal back end).
**Company:** DMC (code `DMC`, the only company).
**Written:** 20 Dec 2026, from the calls the portal makes today.
**Status:** NOT RUN. This list is waiting for the user's "OK Extranet API".

## Ground rules

| Rule | Why |
|---|---|
| Write tests only as **Arabian Oryx Tourism LLC (DXB-143, ERP 548)**, our own supplier | DMC holds real data |
| **W Abu Dhabi (AUH-001)** and other suppliers: GET only, to prove they are refused | W Abu Dhabi is read-only |
| Passwords come from `.env` (`EXTRANET_PASSWORD_548`), which the user fills in. Claude never types or stores a password. | Passwords stay with the user |
| No wrong-password loops. Lockout is already PEXT-13, and a loop would hit the real supplier. | Lockout risk |
| Realistic data only: invoice numbers `AO-INV-2027-xxxx`, real-looking names, notes | DMC rule |
| Every invoice sent by a test is **rejected in the ERP** in the same run, with reason "API test" | No false payables |
| **Redeem (POST)** only once, on a voucher booked for that purpose. A redemption cannot be undone. | Not reversible |
| OCR scan: at most 3 calls per run | May cost money |
| A test that finds a product bug must **fail**. Rule questions are written as questions. | Same as the ERP API suite |
| Run one group at a time and wait for OK before writes | Same as the ERP API suite |

Priority: **H** = must pass before release, **M** = important, **L** = nice to have.

---

## 1. Company and sign-in (11)

| # | P | Scenario | Expected |
|---|---|---|---|
| A1 | H | GET /public/tenants/DMC | 200 with code, portal name, company name. No secrets, no internal ids beyond what the login page needs. |
| A2 | M | GET /public/tenants/dmc (lower case), /public/tenants/%20DMC%20 | Same company, or a clean 404. Never 500. |
| A3 | H | GET /public/tenants/XXXX, empty, 300 characters, `'; DROP--`, `<script>` | 404 or 400 with JSON. Never 500, never echoes the input as HTML. |
| A4 | H | Sign in DXB-143 with the right password (from .env) | 200 with a token. The token holds supplier code, company, role and an expiry. **No password or hash** in the token or the response. |
| A5 | H | Sign in with an empty code, empty password or missing fields | 400 with a clear message. No token. |
| A6 | H | Sign in with an unknown supplier code (one try) | 401 with the **same** message as a wrong password, so it doesn't reveal which codes exist |
| A7 | H | Token lifetime | Expiry is about 2 hours. After expiry every /supplier call answers 401. |
| A8 | H | Call /supplier/profile with no token, a broken token, or a token with one character changed | 401 every time. Never data, never 500. |
| A9 | H | Token **re-signed by hand** with alg `none`, or with another supplierId in the body | 401. The server must not trust the token body without checking the signature. |
| A10 | H | After the ERP switches Portal login off, call with the old token | 401 (works on screen today; confirm in the API) |
| A11 | H | After ERP status = Blocked, or a new password, call with the old token | 401. **Expected to fail today: PEXT-10 and PEXT-12.** |

## 2. One supplier must never see another's data (12)

| # | P | Scenario | Expected |
|---|---|---|---|
| B1 | H | Signed in as 548: GET /supplier/contract-editor/contracts/177 (W Abu Dhabi contract) | 403 or 404. No data. |
| B2 | H | Same for allotment 41 and promotions 33 / 34 of W Abu Dhabi | 403 or 404 |
| B3 | H | Loop over contract ids 1–400 and allotment / promotion ids 1–300 | Only 548's own records answer 200 (today: contract 231) |
| B4 | H | GET /supplier/invoices/{other supplier's id}/file | 403 or 404, never the PDF |
| B5 | H | GET /supplier/redemptions/lookup?code= W Abu Dhabi voucher (000459 / its confirmation number) | Empty result. Never the guest name. |
| B6 | H | POST /supplier/redemptions with itemId of another supplier's booking | 403 or 404. Nothing is redeemed. **Read-only check:** use a cancelled or past item id, never a live W Abu Dhabi voucher. |
| B7 | H | POST /supplier/invoices with reservationId of another supplier's booking | 400 or 403 |
| B8 | H | Add `?supplierId=398`, `?companyId=…` or body field `supplierId` to every list call | Ignored. 548 still sees only its own data. |
| B9 | H | PUT /contract-editor/contracts/177 (other supplier's contract) with a copy of its own body | 403 or 404. The W Abu Dhabi contract is unchanged (checked in the ERP). |
| B10 | M | Change request with `supplierId` of another supplier in the body | Saved for 548 only, or refused |
| B11 | M | Each list (bookings, invoices, contracts, allotments, promotions, redemptions) compared with the ERP for 548 | Same records, no extra ones |
| B12 | M | Error answers (404 / 403) | Don't say whether the record exists for someone else ("not found" in both cases) |

## 3. Profile and change requests (9)

| # | P | Scenario | Expected |
|---|---|---|---|
| C1 | H | GET /supplier/profile | Matches the ERP: name, legal name, code, city, phone +97145572199, email, contacts. **Country = United Arab Emirates (fails today: PEXT-3).** |
| C2 | H | Profile `modules` flags vs the ERP Supplier portal switches | Equal. Changing a switch in the ERP shows on the next call. |
| C3 | H | POST change request: Contact details / Phone, "+971 4 557 2199 → +971 4 557 2200" | 201. Shows in the ERP 548 "From the portal" with old → new. |
| C4 | H | Empty or spaces-only "what should change" | 400 |
| C5 | H | Phone "abc", email "oryx@@reservations" | 400. **Fails today: PEXT-8.** |
| C6 | M | Text of 5,000 characters, emoji, Arabic text "تغيير رقم الهاتف" | Saved exactly, or a clear length limit. Shows correctly in the ERP. |
| C7 | M | HTML / script in the text, e.g. `<img src=x onerror=alert(1)>` | Stored as text. Never runs in the ERP or the portal. |
| C8 | M | Unknown section or field name | 400 |
| C9 | M | GET change requests after the ERP answers Decline / Mark Done | Status and the ERP note come back |

## 4. Contracts (11). Blocked until PEXT-1 is fixed.

| # | P | Scenario | Expected |
|---|---|---|---|
| D1 | H | GET /supplier/contracts | Only own contracts, with code, name, validity, currency and status equal to the ERP |
| D2 | H | GET /contract-editor/contracts/231 | 200 with rates Adult AED 180 / Child AED 90 and cancellation 0–1 day 100%, same as the ERP. **502 today.** |
| D3 | H | GET product-types, lookups, room-categories, meal-plans, product-options | 200 with lists that match the ERP |
| D4 | H | POST new contract "Arabian Oryx New Year's Eve Gala Dhow 2026" (31 Dec 2026, AED 450 / 225) | 201, status **Pending approval**. Appears in the ERP for approval. It does **not** price bookings before approval. |
| D5 | H | ERP approves D4, then a booking on 31 Dec | Price uses the gala rate. The portal shows Approved. |
| D6 | H | A second contract is rejected in the ERP with a reason | Portal GET shows Rejected and the reason. Not used in pricing. |
| D7 | H | Validation: no name, To before From, negative rate, rate 0, currency not on the supplier, validity overlapping another contract | 400 with a clear message for each |
| D8 | H | Rights: with "Can add contracts" = No, POST | **403** from the server (not just a hidden button) |
| D9 | H | Rights: with "Can change contracts" = No, PUT contracts/231 | 403, and the contract is unchanged |
| D10 | M | Document upload: a valid PDF; an .exe renamed .pdf; 11 MB | PDF stored. Fake file and oversize refused with 400. |
| D11 | M | Expired contract (validity ended) | Listed as Expired. PUT refused. |

## 5. Allotments (9). Blocked until PEXT-14 is fixed.

| # | P | Scenario | Expected |
|---|---|---|---|
| E1 | H | GET /supplier/allotments and allotment-editor/allotments/{id}?from&to | Own allotments only. Per-day total / used / available equal to the ERP. |
| E2 | H | POST new allotment for a 548 product, 10 per day, 1–31 Jan 2027, release 3 days | 201, Pending approval. Appears in the ERP. |
| E3 | H | Change request on an approved allotment: lower 15 Jan to 5 | Goes to the ERP as a change. Takes effect only after approval. |
| E4 | H | Stop sale / close dates 20–21 Jan (if allowed) | After approval, B2B and ERP search do not sell those dates |
| E5 | H | Usage: book 1 on the allotment, then cancel | Used +1, then back to 0, in the API and the ERP. **Linked ERP bug PAPI-169: used stays 0.** |
| E6 | H | Validation: negative rooms, To before From, release longer than the stay window, a date in the past | 400 each |
| E7 | H | Rights: with "Can add / change allotments" = No, POST and PUT | 403 |
| E8 | M | Export and the upload template download | Valid xlsx files. Upload of the filled template reads the dates back. |
| E9 | M | Upload a broken or empty xlsx | 400 with a message, never 500 |

## 6. Promotions (8). Blocked until PEXT-15 is fixed.

| # | P | Scenario | Expected |
|---|---|---|---|
| F1 | H | GET /supplier/promotions and promotion-editor/promotions/{id} | Own promotions only, rules equal to the ERP |
| F2 | H | POST "Early Booking 10%" on contract AODC-2627: book 30 days before, stay 1 Feb–31 Mar 2027 | 201, Pending approval |
| F3 | H | ERP approves F2; price a stay in ERP Rate Check | 10% off only when the rules match. Pending or rejected promotions never apply. |
| F4 | H | Validation: 0% / 150% discount, stay-to before stay-from, "stay 4 pay 4", no contract | 400 each |
| F5 | H | Rights: with "Can add / change promotions" = No | 403 |
| F6 | M | Rejected in the ERP with a reason | The API returns Rejected with the reason |
| F7 | M | Promotion on a contract of another supplier (contract id 177) | 403 or 404 |
| F8 | M | Min-guests rule saved and read back (compare with ERP question: promotion 42, min guests = 0) | Value kept exactly |

## 7. Bookings (8)

| # | P | Scenario | Expected |
|---|---|---|---|
| G1 | H | GET /supplier/bookings | Same list as the ERP for 548: 000814, 000815, 000816, 000817 with status, date, guests, net amount |
| G2 | H | Net amount and currency | Equal to the ERP cost. Question: should it show the contract currency (AED) as well as GBP? |
| G3 | H | Guest = lead traveller when named | **Fails today when booked through Book Activity: KAN-325** |
| G4 | H | Status by date | Today = In house, past = Completed (check 000816 on 21 Dec), cancelled = Cancelled |
| G5 | H | On Request line (000817) | Listed as Awaiting confirmation. **Fails today: PEXT-11.** |
| G6 | M | Amendment in the ERP (add a traveller, change pax) | Shows on the next GET |
| G7 | M | Counts on the dashboard tiles = counts from the list | Equal |
| G8 | M | Child ages and pax wording in the data | Ages present; "1 child" not "1 children" (PEXT-9) |

## 8. Invoices (14)

| # | P | Scenario | Expected |
|---|---|---|---|
| H1 | H | GET /supplier/invoices/bookings | Only own bookings that can still be invoiced, plus "not linked" |
| H2 | H | POST invoice AO-INV-2027-0001 for 000816, GBP 73.25, today, due +30 days | 201, status Submitted. Shows in the ERP for review. |
| H3 | H | Same invoice number again (also in lower case or with a trailing space) | 400 "already sent" |
| H4 | H | **A second invoice for the same booking** | Refused or flagged. **Fails today: PEXT-7.** |
| H5 | H | Amount different from the booking cost (GBP 80.00 for 73.25) | Flagged with the difference. **Fails today: PEXT-7.** |
| H6 | H | Validation: no number, number of spaces only, no date, amount 0 / negative / "abc", negative tax, due before invoice date, invoice date in the future | 400 each, with a message |
| H7 | H | Currency other than the supplier's (USD, INR) | 400 |
| H8 | H | File: a real PDF, a JPG, a .docx, an .exe renamed .pdf, 11 MB | PDF / JPG accepted. Others refused with 400. |
| H9 | H | OCR scan of a clear PDF (at most 3 calls) | Values read from the file. Nothing invented. **Fails today: PEXT-6.** |
| H10 | H | GET /supplier/invoices/{id}/file for own invoice | The same file comes back (same size and type) |
| H11 | H | ERP rejects with a reason / books it | The API shows Rejected + reason / Approved + ERP document no. |
| H12 | H | POST while the supplier is Blocked | 403. **Fails today: PEXT-10.** |
| H13 | M | Very long note (5,000 characters), Arabic, emoji, script text | Stored as text, shown safely in the ERP |
| H14 | M | Invoices module switched off in the ERP: GET and POST | 403 from the server (not just hidden) |

## 9. Redemption (9)

| # | P | Scenario | Expected |
|---|---|---|---|
| I1 | H | Lookup by booking ref, by confirmation number, lower case, with spaces | Own voucher found |
| I2 | H | Lookup of a future voucher (000817 / 10 Jan) | Found, marked not yet valid. Redeem refused. |
| I3 | H | Lookup of a cancelled voucher (000815) | Found, marked cancelled. Redeem refused with 400. |
| I4 | H | **Redeem once:** a voucher booked for this test, date = today, desk name "Omar Haddad" | 200. It appears in the ERP Redemptions with time and name. |
| I5 | H | Redeem the same voucher again | 400 "already used" |
| I6 | H | Redeem with an itemId that doesn't exist / is another supplier's | 404 |
| I7 | M | Empty code, 200-character code, `%`, `*`, SQL text | Empty result or 400. Never 500, never "all vouchers". |
| I8 | M | GET /supplier/redemptions totals | Equal to the dashboard tiles and the ERP |
| I9 | M | Redemption module switched off in the ERP | 403 on lookup and POST |

## 10. Rights and modules enforced by the server (6)

| # | P | Scenario | Expected |
|---|---|---|---|
| J1 | H | Every module switched off in the ERP, one at a time: call its endpoints | 403 each, not data |
| J2 | H | Can-add / can-change rights off: POST and PUT on contracts, allotments, promotions | 403 each |
| J3 | H | Rights switched back on | Works again at once, no new sign-in needed |
| J4 | H | W Abu Dhabi (read-only rights): one write attempt per editor, checked to fail **before** anything saves | 403. Nothing changes in the ERP. Run only if the user OKs one W Abu Dhabi write attempt. |
| J5 | M | A token from the ERP (staff login) used on /supplier/* | 401 |
| J6 | M | An Extranet token used on the ERP API | 401 |

## 11. Robustness and speed (8)

| # | P | Scenario | Expected |
|---|---|---|---|
| K1 | H | Broken JSON, wrong content type, empty body on every POST / PUT | 400. Never 500. |
| K2 | H | Unknown or extra fields in the body | Ignored or 400. Never saved into another column. |
| K3 | M | Very large body (2 MB of text) | 413 or 400 |
| K4 | M | Error answers | JSON with a message. No stack trace, server path or SQL text. |
| K5 | M | CORS | Only the Extranet site may call the API from a browser. Not `*` together with credentials. |
| K6 | M | Security headers | HTTPS only, no server version leaked |
| K7 | M | Speed: each GET under 1 s, POST under 2 s (today about 0.2–0.7 s) | Within limit |
| K8 | L | 10 calls in parallel on lists | All 200, same results |

---

## Totals

| Group | Scenarios | Can run today | Blocked by |
|---|---|---|---|
| 1. Company and sign-in | 11 | 11 | – (needs password in .env) |
| 2. Isolation | 12 | 9 | B1, B2, B9 partly by PEXT-1/14/15 |
| 3. Profile and change requests | 9 | 9 | – |
| 4. Contracts | 11 | 1 (D1) | PEXT-1 |
| 5. Allotments | 9 | 1 (E1 list) | PEXT-14 |
| 6. Promotions | 8 | 1 (F1 list) | PEXT-15 |
| 7. Bookings | 8 | 8 | – |
| 8. Invoices | 14 | 14 | – |
| 9. Redemption | 9 | 9 | – |
| 10. Rights and modules | 6 | 4 | J2, J4 partly by PEXT-1/14/15 |
| 11. Robustness and speed | 8 | 8 | – |
| **Total** | **105** | **75** | |

**Expected to fail today (already in Jira):** PEXT-3, 6, 7, 8, 10, 11, 12, KAN-325, PAPI-169.

## Records the run would create (all on Arabian Oryx 548)

- 3–4 invoices (AO-INV-2027-0001…), each rejected in the ERP in the same run. One may be approved to test H11.
- 2 change requests: one real phone change that is put back afterwards, and one declined.
- 1 new booking for the one redemption (I4). Redeeming can't be undone.
- After PEXT-1, PEXT-14 and PEXT-15 are fixed: 1 gala contract, 1 allotment and 1 promotion, with one rejected copy of each.

## Needed from the user before running

1. **OK Extranet API.** Name the groups, or all.
2. Put the 548 portal password in `.env` as `EXTRANET_PASSWORD_548`. Claude doesn't type passwords.
3. Optional: OK for J4, one write attempt as W Abu Dhabi that must be refused.
