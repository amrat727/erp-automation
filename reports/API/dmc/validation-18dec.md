# API validation on DMC - 18 Dec 2026 (full re-run + new Package and Resource tests)

All modules, one file at a time, with ALLOW_DMC_WRITES=1, realistic data, Accounts last. Same safe rules as 14 Dec: no api-auth (wrong-password logins), no bulk files, no year-end / close / revaluation, every test journal reversed.
Runner: `bash scratch/api-run-18dec.sh <group>`; raw results in `reports/API/dmc/run-18dec/` (files ending `-rerun` replace the first run after test fixes).

## Results

| Module | Files | Passed | Failed | Notes |
|---|---|---|---|---|
| Core (incl. core-validation 714/714) | 17 | 2,820 | 1 | PAPI-164 |
| Supplier | 8 | 346 | 4 | PAPI-42, PAPI-163 x2, PAPI-176 |
| Agent | 3 | 196 | 0 | |
| Contracts / Commercial | 3 | 125 | 0 | 70 skipped = coupons, discount offers, pricing rules not in DMC's plan (same as 14 Dec) |
| Other / Products | 3 | 213 | 2 | PAPI-158 x2 |
| Platform | 6 | 1,085 | 1 | PAPI-166 (open question, expected) |
| Reservations | 4 | 297 | 0 | |
| Booking journeys J1-J12 | 1 | 62 | 1 | J99 summary of known bugs PAPI-169..175 |
| **Package (NEW)** | 1 | 37 | 7 | new PAPI-183, 184, 185 |
| **Resource (NEW)** | 1 | 21 | 18 | all known (PAPI-178..182, KAN-305/306) + new variants commented |
| Accounts | 2 | 376 | 1 | PAPI-165 |
| **Total** | **49** | **5,578** | **35** | every failure is a Jira bug or an open owner question |

## New bugs raised in Jira (18 Dec)
- **PAPI-183** (High) Package cancellation rules and cancellation policy text are never saved: 200/201 but read back empty (create, full edit and the policies call). So 150 %, negative, upside-down and overlapping bands are "accepted" too.
- **PAPI-184** (Medium) A package valid only in the past (Jan 2025) can be created.
- **PAPI-185** (Medium) A 5-night hotel inside a 3-night package is saved.

## Comments added to existing bugs (still failing, with new variants)
- PAPI-178: second active PRIMARY vehicle still allowed (own inactive mapping 19 switched on: 200).
- PAPI-179: reversed pair still allowed (own inactive mapping 18 switched on: 200).
- PAPI-180: empty name also accepted on CREATE (resource 78).
- PAPI-181: still open, all 5 values.
- PAPI-182: duplicate driver name also accepted on CREATE (resource 79).
- KAN-305: capacity 10,000 also accepted. KAN-306: birth date 1850 also accepted.

## API changes found (not bugs - tests updated)
- **Supplements and add-ons now belong to a base PRODUCT** (`productId`, 1 = Accommodation, 5 = Excursion) instead of a product type. Existing records were moved already. Updated: core-validation, api-core-masters, api-core-e2e.
- Base products have no active flag (`isActive` null) and ignore the IsActive filter.
- Payment-link e-mail now checks the recipient first: 400 "Add who the email goes to" before 404 for an unknown link (nothing is sent either way).
- **Approved promotions are now applied to activities.** The J9 safari for 2 adults + 1 child is priced 382.73 (contract 425.25 less 10 %) because promotion 42 applies.
- Deleting a package only switches it off and its name stays taken (DUPLICATE_PACKAGE_NAME). This fits the "deactivate, don't delete" rule. The Package test reuses its own package 97 by name.

## Questions for the owner
1. **Promotion 42 "Desert Safari group 10% - 6 guests or more"** (Arabian Dunes, contract 187): its discount has **no minimum guests** (minPax 0), so every safari booking now gets 10 % off. Should the minimum be set to 6?
2. Still open from 14 Dec: PAPI-166 (Pilot Support in chat contacts), service added to a Cancelled reservation, back-dated manual line, line outside the stay.

## Not a bug
- Contract "search finds a contract by its name" failed once, then passed on re-run. Search by full name, part of the name and code all work.
- Test problems found and fixed today: the supplement/add-on field, a duplicate package name hiding the real refusal reasons, leftover inactive mappings hiding PAPI-178/179, and products seen as inactive.

## Data left on DMC by this run
- Packages 97 (Old Dubai Heritage Break, own, reused each run) and 98-103 (bug evidence, renamed "... - withdrawn <id>"): all **switched off, unpublished**.
- Resources 78 (empty name) and 79 (duplicate "Farhan Siddiqui"): created by the bugs, **switched off**.
- Own driver 76, vehicle 77, mappings 17 (active primary), 18 and 19 (inactive): every value checked to be back as before.
- Journey bookings cancelled and test journals reversed by the tests' own clean-up, as on 14 Dec.
