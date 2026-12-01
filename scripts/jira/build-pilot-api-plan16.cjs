// Builds reports/Jira/pilot-api-bugs-plan-1dec-16.json: remaining modules (Commercial, Packages, Tasks, Notifications, Disruptions)
//   node scripts/jira/build-pilot-api-plan16.cjs && node scripts/jira/raise-pilot-api-bugs.mjs reports/Jira/pilot-api-bugs-plan-1dec-16.json
const fs = require('fs');
const env = 'STAGE API https://apiproxy.sahilprojects6856.workers.dev/pilot (Swagger: pilottest.runasp.net/swagger), company sb, 1 Dec 2026';
const L = (a) => ['automation', 'api', ...a];
const C = 'tests/api/api-commercial.spec.ts', R = 'tests/api/api-remaining.spec.ts';
const B = (id, epic, labels, priority, summary, description, test) => ({ id, epic, labels: L(labels), priority, summary: `${id}: ${summary}`, description: `${description}\nEnvironment: ${env} | Automated test: ${test}` });
const plan = { epics: ['Commercial', 'Packages', 'Tasks', 'Notifications', 'Disruptions'], bugs: [
  B('BUG-284', 'Commercial', ['loyalty', 'validation'], 'Medium', 'Loyalty settings accept a redeem currency that does not exist ("ZZZZZZ"), and it can then never be cleared back to empty',
`Module: Commercial > Loyalty settings | Type: Validation | Severity: Medium
Steps: PUT /commercial/loyalty with the current settings and "redeemCurrency": "ZZZZZZ". Then try to put it back to "" (its original value) or null.
Actual: "ZZZZZZ" is saved (HTTP 200). Putting "" back -> 400 "Choose the currency points are earned and redeemed in."; null -> 400. The only way out is another valid code. (Negative points / values, redeem % over 100 and negative expiry ARE refused.)
Expected: 400 for a currency that does not exist.
Note: the automated test hit this on 1 Dec; the company's redeem currency was "" (never set) and is now "AED" because "" can't be saved any more - the loyalty programme itself stays switched OFF (isEnabled false).`, `${C} "loyalty: invalid values are refused and the settings do not change"`),
  B('BUG-285', 'Commercial', ['coupons', 'pricing-rules', 'validation'], 'Low', 'Coupon and pricing rule accept a currency that does not exist; a coupon accepts a per-agent limit above its total usage limit',
`Module: Commercial > Coupons / Pricing rules | Type: Validation | Severity: Low
Steps: POST /commercial/coupons with "currency": "ZZZZZZ" (and separately "usageLimit": 5, "perAgentLimit": 50); POST /commercial/pricing-rules with "currency": "ZZZZZZ".
Actual: HTTP 200 for all three. (All other 30+ invalid inputs ARE refused: empty / long names, value 0 / negative / over 100 %, reversed dates, unknown agent / tier, agent AND tier together.)
Expected: 400 - real currency code; per-agent limit <= usage limit.`, `${C} "coupon create refused: currency that does not exist / per agent limit above usage limit", "pricing rule create refused: currency that does not exist"`),
  B('BUG-286', 'Packages', ['package-create', 'business-rule'], 'High', 'A package created with "isActive": false is saved ACTIVE',
`Module: Packages > create | Type: Bug | Severity: High
Steps: POST /packages with a valid body and "isActive": false (no services). GET /packages/{id}.
Actual: "isActive": true - a half-made package with no services is live straight away (and can show to agents / customers).
Expected: the package keeps isActive false until it is completed and published.`, `${R} "a package created with isActive=false stays inactive (stand-alone)"`),
  B('BUG-287', 'Packages', ['package-create', 'validation'], 'Medium', 'Package create accepts an empty name, pax min 0 / -1, pax max 100000, 0 nights, book-before -1, base price 1e15, pricing type 99 and kind 99',
`Module: Packages > create | Type: Validation | Severity: Medium
Steps: POST /packages with a valid body changed one field at a time: "name": "" ; "paxMin": 0 (and -1); "paxMax": 100000; "nights": 0; "bookBeforeDays": -1; "basePrice": 1e15; "pricingType": 99; "kind": 99.
Actual: HTTP 201 for each. (Name of spaces, reversed dates, pax max below min, negative nights, 1000 nights, negative price, package type 99, price basis 99, no city ARE refused.)
Expected: 400 for each.`, `${R} "package create refused: ..."`),
  B('BUG-288', 'Packages', ['package-create', 'server-error'], 'Medium', 'Package create answers HTTP 500 for a 300 character name, a currency or city that does not exist, and a 100000 character description',
`Module: Packages > create | Type: Server error | Severity: Medium
Steps: POST /packages with "name" of 300 characters; "currencyId": 999999999; "cityIds": [999999999]; "description" of 100000 characters.
Actual: HTTP 500 {"title":"An unexpected error occurred"} each time.
Expected: 400 with the field name / maximum length.`, `${R} "package create refused: name of 300 characters / currency that does not exist / city that does not exist / description of 100000 characters"`),
  B('BUG-289', 'Packages', ['package-list', 'notifications', 'paging', 'server-error'], 'Medium', 'Package list and notification list answer HTTP 500 for page 0, page -1 and page size -5',
`Module: Packages / Notifications > list | Type: Server error | Severity: Medium
Steps: GET /packages?Page=0&PageSize=5 (also Page=-1, PageSize=-5); GET /notifications?page=0&pageSize=5 (also page=-1, pageSize=-5).
Actual: HTTP 500. Same family as PAPI-27, PAPI-81, PAPI-100, PAPI-105.
Expected: 400 or the first page.`, `${R} "page 0", "negative page", "negative page size", "notifications: list paging odd values"`),
  B('BUG-290', 'Packages', ['package-image', 'uploads', 'security'], 'Medium', 'Package image upload accepts a program file named .png (content is not checked)',
`Module: Packages > image | Type: Security / validation | Severity: Medium
Steps: POST /packages/image with a file "d.png" whose bytes start with "MZ" (a Windows program).
Actual: HTTP 200 {"url":"/uploads/packages/<id>.png"}. .exe and .html ARE refused ("Use a JPG, PNG or WebP image."). Same family as PAPI-69 (supplier) and PAPI-84 (agent).
Expected: the content is checked, only real images are stored.`, `${R} "package image upload: a program, an html file and no file are refused"`),
  B('BUG-291', 'Tasks', ['tasks', 'validation'], 'Low', 'Task accepts priority 99 / -1, a due date in 1990 and status -1',
`Module: Tasks | Type: Validation | Severity: Low
Steps: POST /tasks with "priority": 99 (and -1); with "dueDate": "1990-01-01". PUT /tasks/{id}/status {"status": -1}.
Actual: HTTP 200 / 204, saved as sent (priority 99 shows in the list). Only priorities 0-2 exist.
Expected: 400.`, `${R} "task create refused: priority 99 / priority -1 / due date in 1990", "status values that do not exist are refused"`),
  B('BUG-292', 'Tasks', ['tasks', 'notifications', 'not-found'], 'Low', 'Unknown task / notification ids: status change and delete of a task that does not exist answer 204, edit answers 400; marking an unknown notification read answers 204',
`Module: Tasks / Notifications | Type: Wrong status | Severity: Low
Steps: PUT /tasks/999999999 (valid body); PUT /tasks/999999999/status {"status":1}; DELETE /tasks/999999999; POST /notifications/999999999/read.
Actual: 400 "Task not found" (NOT_FOUND) for the edit; 204 (success, nothing happens) for the status change, the delete and the notification.
Expected: 404 for all four - a silent 204 hides mistakes in the caller.`, `${R} "unknown task id -> 404 on edit, status, delete", "notifications: ... unknown id read -> 404"`),
  B('BUG-293', 'Disruptions', ['disruptions', 'not-found', 'integration'], 'Medium', 'Disruption rematch / resolve for an id that does not exist answer 400 with the B2B service\'s 503 text (and rematch takes 5 seconds)',
`Module: Disruptions | Type: Wrong status / error handling | Severity: Medium
Steps: POST /disruptions/999999999/rematch and POST /disruptions/999999999/resolve. (GET /disruptions/999999999 answers 404 "Disruption not found" correctly.)
Actual: 400 "Pilot.Business answered 503: Pilot.Business isn't answering ..." - the disruption is not looked up before the upstream call; rematch waits about 5 seconds.
Expected: 404 before any upstream call; no internal service name in the message. Same family as PAPI-102 (amendments).`, `${R} "disruption list odd filters, unknown ids -> 404, nothing created"`),
] };
fs.writeFileSync('reports/Jira/pilot-api-bugs-plan-1dec-16.json', JSON.stringify(plan, null, 1));
console.log('bugs:', plan.bugs.length);
