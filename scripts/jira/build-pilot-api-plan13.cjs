// Builds reports/Jira/pilot-api-bugs-plan-1dec-13.json: Contract API findings (epic Contract)
//   node scripts/jira/build-pilot-api-plan13.cjs && node scripts/jira/raise-pilot-api-bugs.mjs reports/Jira/pilot-api-bugs-plan-1dec-13.json
const fs = require('fs');
const env = 'STAGE API https://apiproxy.sahilprojects6856.workers.dev/pilot (Swagger: pilottest.runasp.net/swagger), company sb, 1 Dec 2026';
const L = (a) => ['automation', 'api', ...a];
const C = 'tests/api/api-contract-crud.spec.ts', O = 'tests/api/api-contract-other.spec.ts';
const plan = { epics: ['Contract'], bugs: [
  { id: 'BUG-261', epic: 'Contract', labels: L(['contract-create', 'validation']), priority: 'Medium', summary: 'BUG-261: Contract can be created for a service type that does not exist (HTTP 201, saved against id 999999999)',
    description: `Module: Contract > create | Type: Validation | Severity: Medium
Steps: POST /suppliers/18/service-types/999999999/contracts with a valid contract body and "serviceTypeId": 999999999.
Actual: HTTP 201 with the new id. GET /suppliers/services/contracts/{id} shows supplierId 18, serviceTypeId 999999999 - a contract that belongs to no product type. (An unknown SUPPLIER is refused correctly: 404 "Supplier 999999999 was not found".)
Expected: 404 / 400 for the service type.
Environment: ${env} | Automated test: ${C} "supplier or service type that does not exist: create is refused"` },
  { id: 'BUG-262', epic: 'Contract', labels: L(['contract-list', 'not-found']), priority: 'Low', summary: 'BUG-262: Contract, allotment and promotion lists for a supplier or service type that does not exist answer 200 []',
    description: `Module: Contract > supplier lists | Type: Wrong status | Severity: Low
Steps: GET /suppliers/999999999/service-types/2/contracts (and /allotments, /promotions); GET /suppliers/18/service-types/999999999/contracts (and /allotments, /promotions).
Actual: HTTP 200 [] for all six. Same family as PAPI-44 (supplier sub-resources) and PAPI-80 (agent sub-resources).
Expected: 404 for the unknown supplier / service type.
Environment: ${env} | Automated test: ${O} "lists for a supplier / service type that does not exist"` },
  { id: 'BUG-263', epic: 'Contract', labels: L(['contract-create', 'validation', 'time-based']), priority: 'Low', summary: 'BUG-263: Contract flagged "time based" can be saved without a start and end time',
    description: `Module: Contract > create | Type: Validation | Severity: Low
Steps: POST /suppliers/18/service-types/2/contracts with "isTimeBased": true and no "timeStart" / "timeEnd".
Actual: HTTP 201; the contract is time based with timeStart null and timeEnd null.
Expected: 400 - a time based contract needs its times (and the end after the start).
Environment: ${env} | Automated test: ${C} "create refused: time based without times"` },
] };
fs.writeFileSync('reports/Jira/pilot-api-bugs-plan-1dec-13.json', JSON.stringify(plan, null, 1));
console.log('bugs:', plan.bugs.length);
