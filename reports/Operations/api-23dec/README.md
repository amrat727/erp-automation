# Operations API testing - records (23 Dec 2026)

Owner: session "API testing pending items" (API). Screens: session "Operation module testing" (see ../live-22dec/RECORDS.md).
Ids are also in state.json (read by the tests and by the clean-up spec).

## Records created by the API tests - state after clean-up (23 Dec)
All have "(API)" in the name. Clean-up: `tests/api/operations/api-operations-cleanup.spec.ts` (log in cleanup-log.txt).

| What | Id / code | Now |
|---|---|---|
| Driver Yousef Haddad (API) | resource 82 | switched off |
| Driver Sameer Kapoor (API) | resource 83 | switched off |
| Guide Mariam Saleh (API) | resource 84 | switched off |
| Sedan Toyota Camry (API) - Dubai Q 40518 | resource 85 | switched off |
| Van Toyota HiAce (API) - Dubai Q 40733 | resource 86 | switched off |
| Chauffeur Omar Farouk (API) | resource 87 | switched off |
| Own type Airport Chauffeur (API) (allowance per day) | type 67 | switched off |
| Own equipment type First Aid Kit (API) + kits #01-#08 | type 69, resources 91-98 | switched off (kits #01/#04/#07 have 2028 dates in their history, PAPI-197) |
| Driver -> sedan link | mapping 26 | switched off |
| Vehicle category Executive Van 7 seats (API) | EXVAN-API, id 12 | switched off |
| Team Marina Transfers Team (API) | team 1 | switched off |
| Rule Airport transfer - Dubai 1-4 pax (API) | rule 1 | switched off (wrongly-saved rules 2, 3 switched off during the test) |
| Allowance rates API-DRV-DAY / API-DRV-OUT / API-DRV-NIGHT | rates 1, 4, 5 | switched off (wrong rates API-BAD-HUGE 2, API-BAD-OVERLAP 3 off) |
| Booking Lindqvist family - Dubai, 26-28 Jan 2027 | 000822 (lines 551, 552) | lines + reservation Cancelled, unassigned |
| Booking Tanaka couple - Dubai, 26-29 Jan 2027 | 000823 (lines 553, 554) | lines + reservation Cancelled, unassigned |
| Uploaded booking Okonkwo couple - Dubai, 2-5 Feb 2027 | 000826 (line 562) | line + reservation Cancelled |
| Allowance sheet (Omar only, 26-27 Jan 2027) | AS-000001 | discarded (never approved / posted) |
| Bulk tool runs | runs 1-28 in Past runs | history only |

Not done (not approved): Notify, allowance Post / reverse, staff advances / payments - only refusals with unknown ids / empty bodies.
Not changed: operations settings (saved back with the same values), messaging account (read only).

## Do not touch (other session / real data)
- Driver 76, vehicle 77, mapping 17, reservation 000691, 000824, 000825, Hand Radio type 68 + items 88/89 (screens session)
- Reservations 000451-000486 (real), 000817 (PEXT-11 retest)

## Bugs (epic PAPI-188 Operations, all assigned to Sahil)
- PAPI-189 (BUG-440, Medium): GET /system/assignment-rules/test answers 500 (comment added: still 500 with the city set)
- PAPI-190 (BUG-441, High): new contracted lines have no city / supplier on the line
- PAPI-191 (BUG-442, High): duty sheet answers 500 for every resource
- PAPI-192 (BUG-443, High): assignments/apply always 500
- PAPI-193 (BUG-444, Medium): a job can be saved on a different day from the service
- PAPI-194 (BUG-445, Medium): a vehicle can be given a switched-off category
- PAPI-195 (BUG-446, Low): rule with 100,000 pax / Transfer rule on a city-tour product accepted
- PAPI-196 (BUG-447, Medium): overlapping identical allowance rate and AED 1,000,000 rate accepted
- PAPI-197 (BUG-448, Medium): equipment can be issued with a future date (2028) - item then stuck
- PAPI-198 (BUG-449, Medium): allowance line adjustment -10,000 accepted, sheet total AED -9,875
- PAPI-199 (BUG-450, Low): driver -> vehicle link cannot be switched off once the driver is off
