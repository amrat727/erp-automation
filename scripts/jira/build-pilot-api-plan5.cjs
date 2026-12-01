// Builds reports/Jira/pilot-api-bugs-plan-1dec-5.json: write edge-case findings for the Core master lists (epic Core)
//   node scripts/jira/build-pilot-api-plan5.cjs && node scripts/jira/raise-pilot-api-bugs.mjs reports/Jira/pilot-api-bugs-plan-1dec-5.json
const fs = require('fs');
const env = 'STAGE API https://apiproxy.sahilprojects6856.workers.dev/pilot (Swagger: pilottest.runasp.net/swagger), company sb, 1 Dec 2026';
const L = (a, b = []) => ['automation', 'api', ...a, ...b];
const T = 'tests/api/api-core-edge-writes.spec.ts';
const plan = {
  epics: ['Core'],
  bugs: [
    { id: 'BUG-211', epic: 'Core', labels: L(['core-all-lists', 'validation']), priority: 'Low', summary: 'BUG-211: Master lists accept the same name twice when it differs only by a double space inside ("Edge  Twin" next to "Edge Twin")',
      description: `Module: Core > master lists (seen on Amenity, Department, Language) | Type: Validation | Severity: Low
Steps: POST {"name":"QA Edge Twin"}, then POST {"name":"QA Edge  Twin"} (two spaces between the words).
Actual: both records are saved. Spaces at the start / end and capital letters ARE treated as the same name (refused), but spaces inside the name are not.
Expected: the second name is refused as a duplicate (or inner spaces are reduced to one before saving).
Environment: ${env} | Automated test: ${T} "names that differ only by spaces are one name"` },
    { id: 'BUG-212', epic: 'Core', labels: L(['core-all-lists', 'validation']), priority: 'Medium', summary: 'BUG-212: Editing a master record accepts a name of 151 characters (a create refuses it)',
      description: `Module: Core > master lists (seen on Amenity, Department, Language) | Type: Validation | Severity: Medium
Steps: create a record with a normal name, then PUT /core/.../{id} with {"name":"<151 characters>","isActive":true}.
Actual: the edit is saved; the name is now 151 characters. (A create with 151 characters is refused on these lists.)
Expected: the same 150 character limit on edit as on create. Edits to an empty name, spaces only, null and a number ARE refused.
Environment: ${env} | Automated test: ${T} "an edit to a 151 chars name is refused and the old name stays"` },
    { id: 'BUG-213', epic: 'Core', labels: L(['core-all-lists']), priority: 'Low', summary: 'BUG-213: A create with "isActive": false is saved ACTIVE - the flag in the create body is ignored',
      description: `Module: Core > master lists (seen on Amenity, Department, Language) | Type: Bug | Severity: Low
Steps: POST /core/application/amenities {"name":"QA Inactive on create","isActive":false}.
Actual: HTTP 201 and the record is ACTIVE.
Expected: the record is saved inactive as asked (the DTO has the field), or the field is not offered on create.
Environment: ${env} | Automated test: ${T} "a create with isActive=false is saved inactive"` },
  ],
};
fs.writeFileSync('reports/Jira/pilot-api-bugs-plan-1dec-5.json', JSON.stringify(plan, null, 1));
console.log('bugs:', plan.bugs.length);
