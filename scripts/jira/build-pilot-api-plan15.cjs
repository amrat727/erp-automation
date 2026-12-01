// Builds reports/Jira/pilot-api-bugs-plan-1dec-15.json: Accounts API findings (epic Accounts)
//   node scripts/jira/build-pilot-api-plan15.cjs && node scripts/jira/raise-pilot-api-bugs.mjs reports/Jira/pilot-api-bugs-plan-1dec-15.json
const fs = require('fs');
const env = 'STAGE API https://apiproxy.sahilprojects6856.workers.dev/pilot (Swagger: pilottest.runasp.net/swagger), company sb (accounting NOT set up: postingEnabled false), 1 Dec 2026';
const L = (a) => ['automation', 'api', ...a];
const T = 'tests/api/api-accounts.spec.ts';
const B = (id, labels, priority, summary, description, test) => ({ id, epic: 'Accounts', labels: L(labels), priority, summary: `${id}: ${summary}`, description: `${description}\nEnvironment: ${env} | Automated test: ${T} ${test}` });
const plan = { epics: ['Accounts'], bugs: [
  B('BUG-277', ['accounts-lists', 'paging', 'server-error'], 'Medium', 'All six Accounts lists answer HTTP 500 for Page=0, Page=-1 and PageSize=-5 (exchange types, tax, tax details, account groups, chart of accounts, exchange rates)',
`Module: Accounts > master lists | Type: Server error | Severity: Medium
Steps: GET /accounts/exchangetypes?Page=0&PageSize=5 (also Page=-1, PageSize=-5); the same on /accounts/tax, /accounts/taxdetail, /accounts/accountgroup, /accounts/chartofaccounts, /accounts/exchangerates.
Actual: HTTP 500 for all 18 calls. Same family as PAPI-27 (Core), PAPI-57/58 (Supplier), PAPI-81 (Agent), PAPI-100 (Reservation).
Expected: 400, or the first page.`, '"page 0", "negative page", "negative page size" (for each list)'),
  B('BUG-278', ['accounts-periods', 'server-error'], 'Low', 'GET /accounts/periods?year=0, year=-1 and year=99999 answer HTTP 500',
`Module: Accounts > periods | Type: Server error | Severity: Low
Steps: GET /accounts/periods?year=0 (also -1 and 99999).
Actual: HTTP 500 {"title":"An unexpected error occurred"}. (year=abc is refused correctly.)
Expected: 400 with the allowed range of years.`, '"periods year 0 / 99999 / -1"'),
  B('BUG-279', ['accounts-reports', 'validation'], 'Low', 'Trial balance and ageing without dates answer the year 0001 ("from": "0001-01-01", "asOf": "0001-01-01") instead of a default period or an error',
`Module: Accounts > reports | Type: Validation | Severity: Low
Steps: GET /accounts/reports/trial-balance (no from / to); GET /accounts/reports/ageing?partyType=1 (no asOf).
Actual: HTTP 200 with from / to / asOf = 0001-01-01. The ledger report without an account answers 404 "Account 0 was not found" and party balances 400 "Choose agents or suppliers", so the others are inconsistent.
Expected: default to the current financial year / today, or 400 "from and to are required".`, '"the trial balance with no dates does not answer year 0001", "ageing with no date does not answer 0001-01-01"'),
  B('BUG-280', ['exchange-type', 'account-group', 'tax', 'validation', 'server-error'], 'Medium', 'Exchange type, account group and tax: an EMPTY name is saved (HTTP 201), a 300 character name answers HTTP 500',
`Module: Accounts > Exchange types / Account groups / Tax | Type: Validation | Severity: Medium
Steps: POST /accounts/exchangetypes, /accounts/accountgroup, /accounts/tax with "name": "" ; then with a name of 300 characters.
Actual: empty name -> 201, the record is saved with name "" (shown as a blank row; a SECOND empty name is then refused as a duplicate, which hides the problem). 300 characters -> HTTP 500. Name of only spaces IS refused.
Expected: 400 for both, with the maximum length.`, '"exchange type / account group / tax create refused: empty name / name of 300 characters" (the empty-name check passed on later runs only because an earlier run had already created the blank record)'),
  B('BUG-281', ['tax', 'account-group', 'validation'], 'Medium', 'Tax factor "abc", "-5" and "500", account group priority "abc" and "-1", and a 300 character group class are accepted; tax "applied id" that does not exist answers HTTP 500',
`Module: Accounts > Tax / Account groups | Type: Validation | Severity: Medium
Steps: POST /accounts/tax with "factor": "abc" (and "-5", "500"); with "appliedId": 999999999. POST /accounts/accountgroup with "groupPriority": "abc" (and "-1"); with "groupClass" of 300 characters.
Actual: 201 for all except appliedId (HTTP 500). The tax factor is a rate that is later used on invoices, so a negative or text factor is dangerous. Tax-in / tax-out accounts that do not exist ARE refused.
Expected: 400 - a numeric factor between 0 and 100, a positive priority, a maximum class length, and a clear message for an unknown applied id.`, '"tax create refused: factor text / factor -5 / factor 500 / applied id that does not exist", "account group create refused: priority text / priority -1 / class of 300 characters"'),
  B('BUG-282', ['exchange-rate', 'validation', 'server-error'], 'Medium', 'Exchange rate: rate 1e15, an unknown from / to currency and an unknown exchange type answer HTTP 500; effective date 9999-12-31 is accepted',
`Module: Accounts > Exchange rates | Type: Server error / validation | Severity: Medium
Steps: POST /accounts/exchangerates with "rate": 1e15; with "fromCurrencyId": 999999999; "toCurrencyId": 999999999; "exchangeTypeId": 999999999; with "effectiveDate": "9999-12-31".
Actual: HTTP 500 for the first four; 201 for year 9999. (Rate 0 / negative / text, same currency both sides, date 0001-01-01 and bad dates ARE refused with clear messages.)
Expected: 400 with the field name; a realistic maximum rate and date range.`, '"rate create refused: rate 1e15 / from currency / to currency / exchange type that does not exist / date in year 9999"'),
  B('BUG-283', ['tax-detail', 'validation', 'server-error'], 'Medium', 'Tax detail: HTTP 500 when state or service type is missing or unknown, or the tax / "no tax" is unknown; value "abc", "-5", "500", a bad from date, a reversed range and a missing type are accepted',
`Module: Accounts > Tax details | Type: Server error / validation | Severity: Medium
Steps: POST /accounts/taxdetail. A body with type, taxId, stateId, serviceTypeId, fromDate, rangeFrom, rangeTo, value saves (201). Then:
- without "stateId" or without "serviceTypeId" -> HTTP 500; with an unknown stateId / serviceTypeId / taxId, or "taxId": null -> HTTP 500.
- "value": "abc" / "-5" / "500"; "fromDate": "abc"; "rangeFrom": "100" with "rangeTo": "10"; "type": null; "fromDate": null; no range -> HTTP 201 (saved).
Expected: 400 with the field name for each (state, service type and tax are required and must exist; a numeric percentage 0-100; valid dates; range from <= range to).
Note: a tax detail can also be created for a deactivated tax? No - INACTIVE_REFERENCE refuses that correctly.`, '"tax detail create refused: ..." (14 cases)'),
] };
fs.writeFileSync('reports/Jira/pilot-api-bugs-plan-1dec-15.json', JSON.stringify(plan, null, 1));
console.log('bugs:', plan.bugs.length);
