# Test folders

One folder per ERP module. Each folder is a Playwright "project", so `npm run test:<module>` runs it
(see `playwright.config.ts` and `package.json`).

| Folder | What it covers | Run |
|---|---|---|
| `setup/` | Logs in once and saves the session (`auth.setup.ts`); `new-company.setup.ts` for the DMC company | runs automatically before the modules |
| `login/` | Smoke test + login negative/positive (`01-`, `02-`, `03-`) | `npm run test:login` |
| `core/` | Core masters, accounts, organization, products, regions, resources | `npm run test:core` |
| `system/` | Users, Restriction Groups, Configurations, Data Retention, Help | `npm run test:system` |
| `supplier/` | Suppliers, supplier products, contracts, rules | `npm run test:supplier` |
| `agent/` | Agents: screens, forms, CRUD, access, rules | `npm run test:agent` |
| `contracts/` `package/` `quotes/` `reservation/` `crm/` `insights/` `portal-cms/` | The other ERP modules | `npm run test:modules` |
| `e2e/` | Cross-module journeys (real bookings, cleaned up) | `npm run test:e2e` |
| `consistency/` | Every module must Add / Edit / Deactivate the way Core does | `npm run test:consistency` |
| `api/` | API tests, no browser - split by module below | `npm run test:api` |

## `api/` sub-folders

| Folder | Files |
|---|---|
| `api/_helpers/` | Shared code, not tests: fixtures, helpers, endpoint lists, `swagger.json` |
| `api/core/` | `api-core-*`, `api-crud-departments` |
| `api/supplier/` | `api-supplier-*` |
| `api/agent/` | `api-agent-*` |
| `api/contract/` | `api-contract-*`, `api-commercial` (coupons, offers, pricing rules) |
| `api/reservation/` | `api-reservation-*` |
| `api/accounts/` | `api-accounts`, `api-accounts-flows` |
| `api/platform/` | auth, security, lists, platform area, Swagger-generated checks |

**Files that save data are off by default** (the company in `.env` is DMC, a real company): `api-core-company`, `api-core-resources`, `api-platform` and `api-reservation-extras` skip unless `ALLOW_DMC_WRITES=1` is set (see `api/_helpers/dmc-writes.ts`). Turn it on for one approved run only. Their read-only copies (`*-reads.spec.ts`) always run.
| `api/other/` | `api-products-external`, `api-remaining` (packages, tasks, disruptions...) |

Run one area only: `npx playwright test tests/api/supplier`

## What the file name tells you

- `*-ui`, `*-forms`, `*-bug-evidence`, `consistency` - **read-only**, every save is blocked
- `*-crud`, `*-rules`, `*-actions`, `*-cleanup` - **real saves**, only on test data, cleaned up at the end
- `_helpers/` folders hold shared code, not tests
- `supplier-rules`, `supplier-rules2`, `supplier-rules3` = the product owner's answers, rounds 1 / 2 / 3 (16, 17, 19 Nov).
  The names were kept because Jira tickets refer to them.

## Moved on 10 Dec 2026

File names did not change, only folders. Older Jira tickets and reports still give the old path.
To find a file, search for its name, e.g. `tests/api/api-core-masters.spec.ts` is now `tests/api/core/api-core-masters.spec.ts`.
