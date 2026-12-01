// Builds reports/Jira/pilot-api-bugs-plan-30nov-3.json: remaining Core API areas (Feedback, Flex, Notification schedules, Currency, Status)
//   node scripts/jira/build-pilot-api-plan3.cjs && node scripts/jira/raise-pilot-api-bugs.mjs reports/Jira/pilot-api-bugs-plan-30nov-3.json
const fs = require('fs');
const env = 'STAGE API https://apiproxy.sahilprojects6856.workers.dev/pilot (Swagger: pilottest.runasp.net/swagger), company sb, 30 Nov 2026';
const L = (a, b = []) => ['automation', 'api', ...a, ...b];
const plan = {
  epics: ['Core'],
  bugs: [
    { id: 'BUG-197', epic: 'Core', labels: L(['core-application', 'feedback-questions', 'business-rule']), priority: 'Medium', summary: 'BUG-197: Feedback Questions API deletes a group that still has questions and leaves the question without a group',
      description: `Module: Core > Application > Feedback Questions | Type: Business rule / data integrity | Severity: Medium
Steps: 1) POST /core/application/feedback-questions/groups (a group). 2) POST /core/application/feedback-questions with that groupId. 3) DELETE /core/application/feedback-questions/groups/{id}.
Actual: HTTP 200, the group is gone and the question stays with groupId = null (orphan).
Expected: refuse (4xx) while the group still has questions, or ask the user to move / delete them first.
Environment: ${env} | Automated test: tests/api/api-core-setup.spec.ts "a group that still has questions cannot be deleted"` },
    { id: 'BUG-198', epic: 'Core', labels: L(['core-application', 'flex', 'server-error']), priority: 'Medium', summary: 'BUG-198: Flex API returns HTTP 500 when the same Flex code is created twice',
      description: `Module: Core > Application > Flex | Type: Server error | Severity: Medium
Steps: POST /core/application/flex/create {"flexId":1,"code":"QA1","description":"x","module":"x","displayName":"x","active":true} twice.
Actual: the second call returns HTTP 500 (the first returns 201).
Expected: a clean 4xx validation message ("code already exists"), like the other lists answer for duplicates.
Environment: ${env} | Automated test: tests/api/api-core-setup.spec.ts "Flex: the same code twice is refused with a 4xx"` },
    { id: 'BUG-199', epic: 'Core', labels: L(['core-application', 'flex']), priority: 'Medium', summary: 'BUG-199: Flex bulk-active says {"updatedCount":1} but the row stays active',
      description: `Module: Core > Application > Flex | Type: Bug | Severity: Medium
Steps: create a Flex row, then POST /core/application/flex/bulk-active {"ids":[<id>],"active":false}.
Actual: HTTP 200 {"updatedCount":1}, but GET /core/application/flex-id/1 still shows "active": true. A normal PUT /core/application/flex/{id} with "active": false does switch it off.
Expected: bulk switch-off changes the rows it reports.
Environment: ${env} | Automated test: tests/api/api-core-setup.spec.ts "Flex: bulk switch-off really switches the row off"` },
    { id: 'BUG-200', epic: 'Core', labels: L(['core-application', 'flex', 'audit']), priority: 'Low', summary: 'BUG-200: New Flex rows are saved with createdBy = 0 and updatedBy = 0 instead of the logged-in user',
      description: `Module: Core > Application > Flex | Type: Audit data | Severity: Low
Steps: as the company admin create a Flex row and read it back (GET /core/application/flex-id/1).
Actual: "createdBy": 0, "updatedBy": 0.
Expected: the user id of the logged-in user (GET /auth/me userId), so the audit trail shows who did it.
Environment: ${env} | Automated test: tests/api/api-core-setup.spec.ts "Flex: a new row records WHO created it"` },
    { id: 'BUG-201', epic: 'Core', labels: L(['core-system', 'notification-schedules', 'server-error']), priority: 'High', summary: 'BUG-201: Notification schedules list and run history answer HTTP 400 "Pilot.Business isn\'t answering right now, so nothing was sent"',
      description: `Module: Core > Notification Schedules | Type: Availability / wrong status | Severity: High
Steps: GET /core/notification-schedules?companyId=2 and GET /core/notification-schedules/runs?companyId=2&page=1&pageSize=5 (valid company admin token).
Actual: both return HTTP 400 {"title":"Invalid request","detail":"Pilot.Business isn't answering right now, so nothing was sent. Try again in a few minutes."} - repeatable on 30 Nov 2026.
Problems: (1) the schedules cannot be listed at all; (2) a read says "nothing was sent"; (3) a down dependency is reported as a client error 400 instead of 502/503.
Expected: 200 with the schedules; if the dependency is really down, a 503 with a message about loading, not sending.
Because of this the schedule create / edit / delete calls could not be tested.
Environment: ${env} | Automated test: tests/api/api-core-reads.spec.ts "Notification schedules (read)"` },
    { id: 'BUG-202', epic: 'Core', labels: L(['core-application', 'currency', 'validation']), priority: 'Medium', summary: 'BUG-202: Currencies API saves an empty name, a currency that is not in the reference list, and codes of 2 or 10 letters (HTTP 201)',
      description: `Module: Core > Application > Currency | Type: Validation | Severity: Medium
Steps: POST /core/application/currencies with (a) {"code":"QZB","name":"","symbol":"Q"}, (b) {"code":"QZC","name":"QA Auto API Money","symbol":"Q"} (not in GET /core/application/currencies/reference), (c) code "QY", (d) code "QZZZZZZZZZ"; also (e) {"code":"","name":"QA Auto API Money"}.
Actual: all return HTTP 201 and create an active currency (e was seen on the first run; later runs got a duplicate refusal).
Expected: 4xx - a currency must be picked from the reference list (3-letter code and its name), as the screen does. Countries already refuse a country that is not in the reference list.
Environment: ${env} | Automated test: tests/api/api-core-currencies.spec.ts "values that must be refused"` },
    { id: 'BUG-203', epic: 'Core', labels: L(['core-application', 'status', 'validation']), priority: 'Medium', summary: 'BUG-203: Statuses API saves an EMPTY name (HTTP 201)',
      description: `Module: Core > Application > Status | Type: Validation | Severity: Medium
Steps: POST /core/application/statuses {"name":"","stage":0,"statusColour":"#808080", ...flags false}.
Actual: HTTP 201, an active status with no name (it would then show in status lists). A name of only spaces is refused (400).
Expected: 4xx "Name is required". Same family as BUG-183 to BUG-188 and BUG-196.
Environment: ${env} | Automated test: tests/api/api-core-masters.spec.ts "a blank name is refused" (Status)` },
  ],
};
fs.writeFileSync('reports/Jira/pilot-api-bugs-plan-30nov-3.json', JSON.stringify(plan, null, 1));
console.log('bugs:', plan.bugs.length);
