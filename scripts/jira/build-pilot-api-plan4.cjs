// Builds reports/Jira/pilot-api-bugs-plan-30nov-4.json: edge-case, volume and end-to-end findings for the Core module (epic Core)
//   node scripts/jira/build-pilot-api-plan4.cjs && node scripts/jira/raise-pilot-api-bugs.mjs reports/Jira/pilot-api-bugs-plan-30nov-4.json
const fs = require('fs');
const env = 'STAGE API https://apiproxy.sahilprojects6856.workers.dev/pilot (Swagger: pilottest.runasp.net/swagger), company sb, 30 Nov 2026';
const L = (a, b = []) => ['automation', 'api', ...a, ...b];
const plan = {
  epics: ['Core'],
  bugs: [
    { id: 'BUG-204', epic: 'Core', labels: L(['core-all-lists', 'server-error', 'paging']), priority: 'High', summary: 'BUG-204: Every Core list answers HTTP 500 for page=0, a negative page or a negative page size',
      description: `Module: Core > all list endpoints | Type: Server error | Severity: High
Steps: GET any Core list with a wrong paging value, for example /core/application/amenities?page=0&pageSize=5, ?page=-1&pageSize=5, ?page=1&pageSize=-5 (also cities, product types, departments, countries, users, resources ... - seen on every list tested).
Actual: HTTP 500 "An unexpected error occurred".
Expected: 400 with a clear message, or the value is corrected to a valid page (page 1, default size).
Any client or a mistyped URL can trigger it.
Environment: ${env} | Automated test: tests/api/api-core-edge-lists.spec.ts "page 0 / negative page / negative page size -> no server error"` },
    { id: 'BUG-205', epic: 'Core', labels: L(['core-all-lists', 'search']), priority: 'Medium', summary: 'BUG-205: The "Search" parameter of every Core list is ignored - a search for a name that does not exist returns every row',
      description: `Module: Core > all list endpoints | Type: Bug | Severity: Medium
Steps: GET /core/application/amenities?page=1&pageSize=50&Search=zzzz-no-such-name-qq9 (the same on departments, users, countries, restriction groups, ...). Swagger lists "Search" as a parameter of each list.
Actual: HTTP 200 with ALL rows (totalCount = full table). A real word gives the same result.
Expected: only rows that match. What does work: ?Filters[name]=... (contains) and IsActive / SortBy / SortDescending.
Impact: any API client that follows Swagger and uses Search gets the whole table.
Environment: ${env} | Automated test: tests/api/api-core-edge-lists.spec.ts "the documented Search parameter filters the list"` },
    { id: 'BUG-206', epic: 'Core', labels: L(['core-all-lists', 'server-error']), priority: 'Low', summary: 'BUG-206: A very large request (1 MB name) returns HTTP 500 instead of 400 / 413',
      description: `Module: Core > master lists | Type: Server error | Severity: Low
Steps: POST /core/application/amenities (also departments, languages) with a name of 1,000,000 characters.
Actual: HTTP 500.
Expected: 400 or 413 (payload too large) - and a name limit of 150 as on the screens.
Environment: ${env} | Automated test: tests/api/api-core-edge-writes.spec.ts "a 1 MB name is refused quickly"` },
    { id: 'BUG-207', epic: 'Core', labels: L(['core-region', 'provinces', 'server-error']), priority: 'Medium', summary: 'BUG-207: Provinces API returns HTTP 500 when the province lists a city id that does not exist',
      description: `Module: Core > Region > Province | Type: Server error | Severity: Medium
Steps: POST /core/region/provinces {"id":0,"name":"x","countryId":<valid>,"cityIds":[999999999],"isActive":true,"companyId":<own>}.
Actual: HTTP 500.
Expected: 4xx "city not found". Other child links are refused cleanly (state with a missing country, landmark with a missing city, class / supplement / add-on with a missing type).
Environment: ${env} | Automated test: tests/api/api-core-e2e.spec.ts "a province cannot list a city that does not exist"` },
    { id: 'BUG-208', epic: 'Core', labels: L(['core-region', 'states', 'integrity']), priority: 'Medium', summary: 'BUG-208: Deactivating a State leaves its Cities active (an active city under an inactive state)',
      description: `Module: Core > Region > State / City | Type: Data integrity | Severity: Medium
Steps: create a state and an active city in it; DELETE /core/region/states/{id} (or PUT isActive=false).
Actual: the state becomes inactive, the city stays active.
Expected: the deactivation is refused ("deactivate its cities first", like resource types do) or the cities follow.
Environment: ${env} | Automated test: tests/api/api-core-e2e.spec.ts "deactivating the STATE while its city is active"` },
    { id: 'BUG-209', epic: 'Core', labels: L(['core-product', 'product-types', 'integrity']), priority: 'Medium', summary: 'BUG-209: Deactivating a Product Type leaves its Classes active (an active class under an inactive type)',
      description: `Module: Core > Product > Product Type / Class | Type: Data integrity | Severity: Medium
Steps: create a product type and an active class in it; DELETE /core/product/types/{id}.
Actual: the type becomes inactive, the class stays active.
Expected: refused (like a resource type that still has resources) or the class follows.
Environment: ${env} | Automated test: tests/api/api-core-e2e.spec.ts "deactivating the TYPE while a class is active"` },
    { id: 'BUG-210', epic: 'Core', labels: L(['core-resource', 'resource-types', 'business-rule']), priority: 'Medium', summary: 'BUG-210: A Resource Type cannot be deactivated even after ALL its resources are deactivated ("Deactivate its resources first")',
      description: `Module: Core > Resource > Resource Type | Type: Business rule | Severity: Medium
Steps: create a resource type, create two resources of it, deactivate both resources, then DELETE /core/resource/types/{id}.
Actual: HTTP 400 RESOURCETYPE_IN_USE "Cannot deactivate a resource type that still has resources. Deactivate its resources first." although every resource of the type is inactive.
Expected: only ACTIVE resources block the deactivation. As it is, a type that ever had a resource can never be deactivated (the QA test types of this run stay active for ever).
Environment: ${env} | Automated test: tests/api/api-core-e2e.spec.ts "a resource type whose resources are ALL inactive can be deactivated"` },
  ],
};
fs.writeFileSync('reports/Jira/pilot-api-bugs-plan-30nov-4.json', JSON.stringify(plan, null, 1));
console.log('bugs:', plan.bugs.length);
