// Builds reports/Jira/pilot-api-bugs-plan-30nov-2.json: Users, Company, Resource API bugs for Jira space PAPI (epic Core, sub-module = label)
//   node scripts/jira/build-pilot-api-plan2.cjs && node scripts/jira/raise-pilot-api-bugs.mjs reports/Jira/pilot-api-bugs-plan-30nov-2.json
const fs = require('fs');
const env = 'STAGE API https://apiproxy.sahilprojects6856.workers.dev/pilot (Swagger: pilottest.runasp.net/swagger), company sb, 30 Nov 2026';
const L = (a, b = []) => ['automation', 'api', 'validation', ...a, ...b];
const plan = {
  epics: ['Core'],
  bugs: [
    { id: 'BUG-192', epic: 'Core', labels: L(['core-system', 'users']), priority: 'High', summary: 'BUG-192: Users API saves a user with an empty user name, an invalid email, an empty name, no restriction group or an invalid role (HTTP 201)',
      description: `Module: Core > System > Users | Type: Validation | Severity: High (login accounts)
Steps: log in via POST /auth/login, then POST /core/application/users with ONE of these wrong values (the rest valid, strong password):
 1. "userName": "" 2. "email": "not-an-email" 3. "name": "" 4. "restrictionGroupId": null 5. "role": 99
Actual: every one returns HTTP 201 and creates an account. (A role of 99 is stored and then listed with role 99; the screen only allows 1-3.)
Expected: 4xx validation error for each, as the Add User screen does (the screen also requires a Restriction Group).
Correct already: weak passwords (too short / letters only / digits only / no symbol) and an existing user name are refused.
Note: after the first run a blank user name gets a duplicate refusal, so repeat on a clean list.
Environment: ${env} | Automated test: tests/api/api-core-users.spec.ts "create input that must be refused"
Test data: all accounts made by the test were deactivated.` },
    { id: 'BUG-193', epic: 'Core', labels: L(['core-system', 'users'], ['server-error']), priority: 'Medium', summary: 'BUG-193: Users API set-active on an unknown user id returns HTTP 500 instead of 404',
      description: `Module: Core > System > Users | Type: Server error | Severity: Medium
Steps: POST /core/application/users/setactive/999999999?isActive=false (valid token).
Actual: HTTP 500 {"title":"An unexpected error occurred","status":500}.
Expected: 404 Not Found like GET / DELETE / reset-2fa on the same id (reset-password answers 400 USER_NOT_FOUND, which is also not a 500).
Environment: ${env} | Automated test: tests/api/api-core-users.spec.ts "set-active gives 404"` },
    { id: 'BUG-194', epic: 'Core', labels: L(['core-company', 'security']), priority: 'Highest', summary: 'BUG-194: A company admin can deactivate their OWN company through the API (HTTP 200) - the whole company is locked out and the admin cannot undo it',
      description: `Module: Core > Company | Type: Business rule / availability | Severity: Highest
Steps: as the company admin, PUT /core/Companies/{own id} with the company's normal values and "isActive": false.
Actual: HTTP 200. Right after, EVERY call for the company (including login-based calls, users list, GET /core/Companies/mine) returns 403 {"errorCode":"COMPANY_INACTIVE","message":"Company account has been deactivated"}. The company admin cannot reactivate it (PUT is also 403); only a Platform admin can.
Expected: a company admin cannot deactivate their own company (4xx), or at least must be warned/blocked; deactivation is a Platform-admin action.
Impact: one wrong request locks a whole tenant out. It happened to the QA Sandbox company on 30 Nov and was repaired by a Platform admin.
Environment: ${env} | Automated test: removed after the incident (tests/api/api-core-company.spec.ts, comment at the top)` },
    { id: 'BUG-195', epic: 'Core', labels: L(['core-company']), priority: 'Medium', summary: 'BUG-195: Company API saves an invalid email and an EMPTY company name (HTTP 200)',
      description: `Module: Core > Company | Type: Validation | Severity: Medium
Steps: as the company admin, PUT /core/Companies/{own id} with the normal values but (a) "email": "not-an-email", then (b) "name": "".
Actual: both return HTTP 200 and are saved (the company shows an invalid email / no name). Values were restored right after.
Expected: 4xx validation errors. Correct already: fewer licenses than are in use, a negative license count, and a name over 150 characters are refused.
Environment: ${env} | Automated test: tests/api/api-core-company.spec.ts "values that must be refused"` },
    { id: 'BUG-196', epic: 'Core', labels: L(['core-resource']), priority: 'Medium', summary: 'BUG-196: Resource Types API saves an EMPTY name (HTTP 201)',
      description: `Module: Core > Resource > Resource Type | Type: Validation | Severity: Medium
Steps: POST /core/resource/types {"name":"","description":"x","resourceClass":1,"isActive":true}.
Actual: HTTP 201, an active resource type with no name is created. A name of only spaces is refused (400).
Expected: 4xx "Name is required" as on the screen. Same family as BUG-183 to BUG-188.
Environment: ${env} | Automated test: tests/api/api-core-masters.spec.ts "a blank name is refused" (Resource Type)` },
  ],
};
fs.writeFileSync('reports/Jira/pilot-api-bugs-plan-30nov-2.json', JSON.stringify(plan, null, 1));
console.log('bugs:', plan.bugs.length);
