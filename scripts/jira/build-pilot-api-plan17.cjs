// Builds reports/Jira/pilot-api-bugs-plan-1dec-17.json: two findings from the 1 Dec validation re-run
//   node scripts/jira/build-pilot-api-plan17.cjs && node scripts/jira/raise-pilot-api-bugs.mjs reports/Jira/pilot-api-bugs-plan-1dec-17.json
const fs = require('fs');
const env = 'STAGE API https://apiproxy.sahilprojects6856.workers.dev/pilot (Swagger: pilottest.runasp.net/swagger), company sb, 1 Dec 2026';
const L = (a) => ['automation', 'api', ...a];
const plan = { epics: ['Packages', 'Reservation'], bugs: [
  { id: 'BUG-294', epic: 'Packages', labels: L(['package-edit', 'validation']), priority: 'Medium', summary: 'BUG-294: A package that create accepts (no hotel) can never be edited - edit answers 400 "A package needs at least one hotel"',
    description: `Module: Packages > create / edit | Type: Inconsistent rule | Severity: Medium
Steps: POST /packages with a valid body and "services": [] -> 201. Then PUT /packages/{id} with exactly the same body (only basePrice changed).
Actual: 400 {"errorCode":"HOTEL_REQUIRED","detail":"A package needs at least one hotel."}. Create does not apply the rule, edit does - the package is stuck (and with PAPI-119 it is also ACTIVE).
Expected: the same rule on create and edit (refuse on create, or allow on edit until publish).
Environment: ${env} | Automated test: tests/api/api-remaining.spec.ts "a package that create accepts can also be edited"` },
  { id: 'BUG-295', epic: 'Reservation', labels: L(['reservation-itinerary', 'validation', 'server-error']), priority: 'Medium', summary: 'BUG-295: POST /reservations/{id}/itinerary answers HTTP 500 for kind 99, a negative amount, an end date before the start, and -1 adults',
    description: `Module: Reservation > itinerary | Type: Server error | Severity: Medium
Steps: on a QA reservation, POST /reservations/{id}/itinerary with {"kind":99,...}; with "amount": -5; with "serviceEndDate" before "serviceDate"; with "adultCount": -1.
Actual: HTTP 500 {"title":"An unexpected error occurred"} for all four. (A service date of "abc" IS refused with 400.)
Expected: 400 with the field name.
Environment: ${env} | Automated test: tests/api/api-reservation-writes.spec.ts "itinerary: an item with bad input is refused"` },
] };
fs.writeFileSync('reports/Jira/pilot-api-bugs-plan-1dec-17.json', JSON.stringify(plan, null, 1));
console.log('bugs:', plan.bugs.length);
