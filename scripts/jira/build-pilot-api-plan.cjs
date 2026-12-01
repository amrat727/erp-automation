// Builds reports/Jira/pilot-api-bugs-plan-30nov.json = the API bugs, module-wise, for the new Jira space "Pilot-API".
//   node scripts/jira/build-pilot-api-plan.cjs
const fs = require('fs');
const env = 'STAGE API https://apiproxy.sahilprojects6856.workers.dev/pilot (Swagger: pilottest.runasp.net/swagger), company sb, 30 Nov 2026';
const blank = (mod, lists, t) => `Module: ${mod} | Type: Validation | Severity: Medium
Steps: log in via POST /auth/login, then POST {"name":"", ...required fields} to each list below.
Actual: HTTP 201 - a record with an EMPTY name is created, active, and shows in the list. Lists: ${lists}.
A name of only spaces ("   ") is refused with 400, so only the empty string gets through.
Expected: 4xx validation error as the screen does ("Name is required"); nothing saved.
Note: once one blank record exists the next blank gets a duplicate-name refusal, so repeat on a clean list.
Environment: ${env} | Automated test: ${t} | Earlier single ticket: KAN-209 (BUG-182)`;
const T = 'tests/api/api-core-masters.spec.ts';
const L = (a, b = []) => ['automation', 'api', 'validation', ...a, ...b];

const plan = {
  space: { name: 'Pilot-API', key: 'PAPI', note: 'Jira project to create - connector cannot create projects, REST token invalid, browser pane not signed in' },
  epics: ['Core – Application', 'Core – Accounts', 'Core – Region', 'Core – Product', 'Core – System (Restriction Groups)'],
  bugs: [
    { id: 'BUG-183', epic: 'Core – Application', labels: L(['core-application']), priority: 'Medium', summary: 'BUG-183: Core API (Application) saves an EMPTY name (HTTP 201) on Roles, Amenities, Themes, Languages', description: blank('Core > Application', 'Roles /core/application/contacttypes, Amenities, Themes, Languages', T) },
    { id: 'BUG-184', epic: 'Core – Accounts', labels: L(['core-accounts']), priority: 'Medium', summary: 'BUG-184: Core API (Accounts) saves an EMPTY name (HTTP 201) on Departments and Branches', description: blank('Core > Accounts', 'Departments /core/accounts/departments, Branches /core/accounts/branches', T) },
    { id: 'BUG-185', epic: 'Core – Region', labels: L(['core-region']), priority: 'Medium', summary: 'BUG-185: Core API (Region) saves an EMPTY name (HTTP 201) on States, Markets, Landmarks, Provinces', description: blank('Core > Region', 'States, Markets, Landmarks, Provinces (/core/region/...). Cities not clear: the repeated city code was refused first', T) },
    { id: 'BUG-186', epic: 'Core – Region', labels: L(['core-region']), priority: 'Medium', summary: 'BUG-186: Core API Countries saves an EMPTY code or EMPTY name (HTTP 201)',
      description: `Module: Core > Region > Country | Type: Validation | Severity: Medium
Steps: POST /core/region/countries {"code":"","name":"QA Auto API Land","isActive":true}, and {"code":"QAZ","name":"","isActive":true}.
Actual: both return 201 and create an active country (empty code / empty name). Codes of 2 or 10 letters and a country not in the reference list ARE refused.
Expected: 4xx - a country needs a code and a name from the reference list (GET /core/region/countries/reference).
Environment: ${env} | Automated test: tests/api/api-core-countries.spec.ts "empty code / empty name is refused"` },
    { id: 'BUG-187', epic: 'Core – Region', labels: L(['core-region']), priority: 'Low', summary: 'BUG-187: Core API Provinces accepts a 151-character name (all other master lists refuse it)',
      description: `Module: Core > Region > Province | Type: Validation | Severity: Low
Steps: POST /core/region/provinces with a name of 151 characters.
Actual: HTTP 201, saved. The 15 other master lists tested refuse a name over 150 characters.
Expected: refused like the others (screen limit 150).
Environment: ${env} | Automated test: ${T} "a name over 150 characters is refused" (Province)` },
    { id: 'BUG-188', epic: 'Core – Product', labels: L(['core-product']), priority: 'Medium', summary: 'BUG-188: Core API (Product) saves an EMPTY name (HTTP 201) on Product Types, Classes, Room Types, Supplements, Add-ons', description: blank('Core > Product', 'Product Types, Product Classes, Room Types, Supplements, Add-ons (/core/product/...)', T) },
    { id: 'BUG-189', epic: 'Core – System (Restriction Groups)', labels: L(['core-system']), priority: 'High', summary: 'BUG-189: Restriction Groups API saves a group with an EMPTY name (HTTP 201)',
      description: `Module: Core > System > Restriction Groups | Type: Validation | Severity: High (access-rights data)
Steps: POST /core/application/restrictions {"name":"","permissions":{...}}.
Actual: 201, an active group with no name. A name of only spaces is refused (400).
Expected: 4xx, as the screen ("Name is required").
Environment: ${env} | Automated test: tests/api/api-core-restrictions.spec.ts "an empty name is refused"` },
    { id: 'BUG-190', epic: 'Core – System (Restriction Groups)', labels: L(['core-system']), priority: 'Low', summary: 'BUG-190: Restriction Groups API accepts a name over 150 characters',
      description: `Module: Core > System > Restriction Groups | Type: Validation | Severity: Low
Steps: POST /core/application/restrictions with a 200-character name.
Actual: 201, saved with the full long name.
Expected: refused (limit 150 on the other master screens).
Environment: ${env} | Automated test: tests/api/api-core-restrictions.spec.ts "a name over 150 characters is refused"` },
    { id: 'BUG-191', epic: 'Core – System (Restriction Groups)', labels: L(['core-system'], ['security']), priority: 'High', summary: 'BUG-191: Restriction Groups API saves permissions for a module key that does not exist',
      description: `Module: Core > System > Restriction Groups | Type: Validation / security | Severity: High
Steps: POST /core/application/restrictions {"name":"...","permissions":{"no.such.module":{"view":true,"add":true,"modify":true,"delete":true}}}.
Actual: 201 - the unknown module key is stored in the group.
Expected: 4xx - only keys from GET /core/application/restrictions/module-tree may be granted (within company-ceiling).
Environment: ${env} | Automated test: tests/api/api-core-restrictions.spec.ts "a module key that does not exist is refused"` },
  ],
};
fs.writeFileSync('reports/Jira/pilot-api-bugs-plan-30nov.json', JSON.stringify(plan, null, 1));

let f = fs.readFileSync('reports/API/Core-API-findings-30nov.md', 'utf8');
f += `
## Extended run (Countries, Provinces, Restriction Groups)
- Countries: empty code and empty name are saved (201); wrong-length codes and non-reference countries are refused.
- Provinces: empty name saved; a 151-character name is saved (the other lists refuse it).
- Restriction Groups: empty name saved; 200-character name saved; permissions for a module key that does not exist are saved. Whitespace-only name is refused.
- Ordinary CRUD, search, Active filter, 404s and soft delete behave on all three.
To raise module-wise in the new Pilot-API space: reports/Jira/pilot-api-bugs-plan-30nov.json (BUG-183..191).
`;
fs.writeFileSync('reports/API/Core-API-findings-30nov.md', f);

const p = 'C:/Users/Test Account/.claude/projects/C--Users-Test-Account-Documents-erp-automation/memory/api-automation.md';
let m = fs.readFileSync(p, 'utf8');
m = m.replace('countries, provinces, restrictions, users,', 'users,');
m += `
30 Nov late: Countries (api-core-countries.spec.ts), Provinces (in the masters spec) and Restriction Groups (api-core-restrictions.spec.ts) covered. User ordered a NEW Jira space "Pilot-API" with module-wise epics for ALL API bugs; plan = reports/Jira/pilot-api-bugs-plan-30nov.json (BUG-183..191, replaces the single KAN-209, which stays in KAN until the user decides). Space NOT created yet: connector cannot create projects, REST token invalid, browser pane not signed in to Jira (user signs in there, or creates the space and gives the key). Next free id BUG-192.
`;
fs.writeFileSync(p, m);
console.log('plan bugs:', plan.bugs.length);
