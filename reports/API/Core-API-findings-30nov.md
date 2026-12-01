# Core API findings - 30 Nov 2026

Suite: `npm run test:api` (tests/api). Core CRUD: `tests/api/api-core-masters.spec.ts` (16 masters x 11 checks: Role, Amenity, Theme, Language, View Type, Room Category, Department, Branch, State, City, Market, Landmark, Product Type, Product Class, Room Type, Supplement, Add-on).

## F1 - Blank name is SAVED by the API (HTTP 201) - the UI blocks it ("Name is required")
Seen on 7 of 8 masters on the first run: Role (contacttypes), Amenity, Theme, Language, View Type, Room Category, Branch;
Department too (id 24, nameless). The record is created active with name "".
Caveat: once a blank record exists, the next blank save gets a duplicate-name refusal, so the "blank name" check
passes on later runs. Judge it on a clean data set. All blank records made were deactivated.

Update (extended run): also saved on State, Market, Landmark, Product Type, Product Class, Room Type, Supplement and Add-on (16 masters in all).
Precisely: an EMPTY name `""` is saved (HTTP 201); a whitespace-only name `"   "` is refused (400). City was masked by its duplicate code.

## F2 - Roles cannot be deactivated with PUT isActive=false
`400 INACTIVE_CONTACTTYPE "Reactivate this Role before editing it."` - Roles need DELETE to deactivate; the other masters accept the PUT.
Probably by design, but different from the other masters (the suite handles both).

## Behaviour confirmed (not bugs)
- DELETE on a master is a soft delete: 204, record stays with isActive=false.
- Duplicate name (also other capitals) refused 4xx; unknown id -> 404 on get/put/delete; Search and IsActive filters work.
- Over-150-character name: refused on all 8 masters (or saved check passed).

## Extended run (Countries, Provinces, Restriction Groups)
- Countries: empty code and empty name are saved (201); wrong-length codes and non-reference countries are refused.
- Provinces: empty name saved; a 151-character name is saved (the other lists refuse it).
- Restriction Groups: empty name saved; 200-character name saved; permissions for a module key that does not exist are saved. Whitespace-only name is refused.
- Ordinary CRUD, search, Active filter, 404s and soft delete behave on all three.
To raise module-wise in the new Pilot-API space: reports/Jira/pilot-api-bugs-plan-30nov.json (BUG-183..191).

## Remaining Core areas (Feedback, Flex, Notification schedules, Currency, Status) - raised as PAPI-20..26 (BUG-197..203)
- Feedback Questions: deleting a group that still has questions succeeds and orphans the question.
- Flex: duplicate code -> HTTP 500; bulk-active reports updatedCount but changes nothing; createdBy/updatedBy are 0.
- Notification schedules: list and run history answer 400 "Pilot.Business isn't answering right now" (writes could not be tested).
- Currencies: empty name, non-reference currency, 2- and 10-letter codes are saved. Statuses: empty name saved.
- Behaves: Sales Channels, Desk Locations (need an approved active hotel supplier), Audit trail, templates catalogs, supplier connectors, lookups, platform-only areas (errors, leads, repairs -> 403).
- Caveat: blank/duplicate-type checks look green on later runs once a stray record exists (duplicate refusal masks them). Judge on a clean data set.
Not covered: notification-schedule writes, template previews, portal-content writes, company settings writes (payment, portal, providers, supplier connection values), leads close/reopen, repairs, providers CRUD, flex bulk-upsert/bulk-delete.
