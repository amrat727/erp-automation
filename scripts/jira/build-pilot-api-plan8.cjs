// Builds reports/Jira/pilot-api-bugs-plan-1dec-8.json: Supplier edge-case and volume findings (epic Supplier)
//   node scripts/jira/build-pilot-api-plan8.cjs && node scripts/jira/raise-pilot-api-bugs.mjs reports/Jira/pilot-api-bugs-plan-1dec-8.json
const fs = require('fs');
const env = 'STAGE API https://apiproxy.sahilprojects6856.workers.dev/pilot (Swagger: pilottest.runasp.net/swagger), company sb, 1 Dec 2026';
const L = (a, b = []) => ['automation', 'api', ...a, ...b];
const plan = {
  epics: ['Supplier'],
  bugs: [
    { id: 'BUG-233', epic: 'Supplier', labels: L(['supplier-create', 'concurrency']), priority: 'High', summary: 'BUG-233: Creating suppliers at the same moment fails: about half answer 400 DUPLICATE_KEY although every name is different',
      description: `Module: Supplier > create | Type: Concurrency | Severity: High
Steps: send 12 POST /supplier/suppliers at the same moment, each with a DIFFERENT name (QA ... 00 to 11), same city.
Actual: 6 of 12 return HTTP 201 (codes DXB-206..211); the other 6 return 400 {"title":"Duplicate value","detail":"A record with the same unique value already exists.","errorCode":"DUPLICATE_KEY"}. The same thing happened in a first 20-supplier volume run (several creates refused). Four at a time worked in other runs.
Expected: all 12 are saved, each with its own code. The generated supplier code (DXB-nnn) is most likely handed out twice under load; a unique-key clash must not reach the user, and the message does not say what clashed.
Impact: bulk imports, the B2B / integrations creating suppliers in parallel, double-clicks.
Environment: ${env} | Automated test: tests/api/api-supplier-volume.spec.ts "8 creates of DIFFERENT suppliers at the same moment"` },
    { id: 'BUG-234', epic: 'Supplier', labels: L(['supplier-list', 'server-error', 'paging']), priority: 'High', summary: 'BUG-234: The supplier list answers HTTP 500 for page=0, a negative page or a negative page size',
      description: `Module: Supplier > list | Type: Server error | Severity: High
Steps: GET /supplier/suppliers?page=0&pageSize=5, ?page=-1&pageSize=5, ?page=1&pageSize=-5.
Actual: HTTP 500 "An unexpected error occurred" for each (same as every Core list, see PAPI-27).
Expected: 400, or the value is corrected to a valid page.
Environment: ${env} | Automated test: tests/api/api-supplier-edge.spec.ts "page 0 / negative page / negative page size"` },
    { id: 'BUG-235', epic: 'Supplier', labels: L(['supplier-list', 'search']), priority: 'Medium', summary: 'BUG-235: The "Search" parameter of the supplier list is ignored - a search for a name that does not exist returns every supplier',
      description: `Module: Supplier > list | Type: Bug | Severity: Medium
Steps: GET /supplier/suppliers?page=1&pageSize=50&Search=zzzz-no-such-name-qq9 (Search is in Swagger).
Actual: HTTP 200 with all suppliers (same as every Core list, see PAPI-28). What works: ?Filters[name]=..., IsActive, SortBy, SortDescending and the separate lookup GET /suppliers?search=...
Expected: Search filters the list.
Environment: ${env} | Automated test: tests/api/api-supplier-edge.spec.ts "the documented Search parameter filters the supplier list"` },
    { id: 'BUG-236', epic: 'Supplier', labels: L(['supplier-create', 'validation']), priority: 'Low', summary: 'BUG-236: Supplier names that differ only by a double space inside are saved as two suppliers',
      description: `Module: Supplier > create | Type: Validation | Severity: Low
Steps: POST a supplier "QA Edge Twin", then "QA Edge  Twin" (two spaces).
Actual: both are saved (the duplicate-name rule treats them as different). Spaces at the start / end and capital letters ARE handled (trimmed / refused).
Expected: the second one is refused as a duplicate (same as the Core lists, PAPI-34).
Environment: ${env} | Automated test: tests/api/api-supplier-edge.spec.ts "a name that differs only by a double space inside"` },
    { id: 'BUG-237', epic: 'Supplier', labels: L(['supplier-create', 'server-error']), priority: 'Low', summary: 'BUG-237: A supplier create with a 1 MB name returns HTTP 500 instead of 400 / 413',
      description: `Module: Supplier > create | Type: Server error | Severity: Low
Steps: POST /supplier/suppliers with a name of 1,000,000 characters.
Actual: HTTP 500.
Expected: 400 or 413, and the 150 character name limit (see PAPI-40, PAPI-29).
Environment: ${env} | Automated test: tests/api/api-supplier-edge.spec.ts "1 MB name is refused quickly"` },
  ],
};
fs.writeFileSync('reports/Jira/pilot-api-bugs-plan-1dec-8.json', JSON.stringify(plan, null, 1));
console.log('bugs:', plan.bugs.length);
