# View-only user check - 18 Dec 2026

User "Group" (id 36), restriction group 40 "Auditor View Only" (View on 128 modules, Add/Edit/Delete off; 7 Commercial modules hidden; Show Cost + Show Sell on). Build d6d347b6, company DMC. The user signed in in the browser pane.

## Screens (109 menu pages + detail pages)
- Correct: all Core masters, Region, Product, Resource, Organization, Accounts, Finance reports, System, Portal CMS, Supplier list + supplier 548, Contracts, Package 89, Quotes, Reservations, Enquiries, Amendments, Feedback, Restriction Group list. No Add/Edit/Delete, switches greyed out.
- Wrong: Flex 1-10 (Add Flex, edit pencils, Active switches) -> KAN-317; Agent list + agent 761 (Add Agent, Edit of all fields, Change photo) -> KAN-318; Restriction Group page /restrictions/40 (74 of 86 permission boxes enabled) -> KAN-319.
- Not bugs: own user page Edit (name, email, phone, city = self-service; group not editable); Supplier Statements "Reconcile" (compare only); Contracts row ticks (selection).

## Server (API)
- 403 correctly: Accounts (journals, CoA, exchange rates, tax, price rules, recurring journals), CRM enquiries, resource fields, company edit.
- NOT refused (404 on unknown id instead of 403): users, restriction groups, languages, countries, product types, agents, suppliers, packages, portal content, quote/reservation status, amendment reject.
- Proven: as "Group", language 311 (made by admin for the test) was renamed + deactivated (200) and deleted (204). -> PAPI-186 (Highest).
- Delete not in Audit History; Flex PUT/DELETE unknown id = 500 -> PAPI-187 (Low).

## Data
Only language 311 "Swahili" was created for the test; it is deleted. Nothing else saved.
