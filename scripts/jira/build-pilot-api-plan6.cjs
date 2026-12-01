// Builds reports/Jira/pilot-api-bugs-plan-1dec-6.json: Supplier API findings (new epic Supplier, sub-module = label)
//   node scripts/jira/build-pilot-api-plan6.cjs && node scripts/jira/raise-pilot-api-bugs.mjs reports/Jira/pilot-api-bugs-plan-1dec-6.json
const fs = require('fs');
const env = 'STAGE API https://apiproxy.sahilprojects6856.workers.dev/pilot (Swagger: pilottest.runasp.net/swagger), company sb, 1 Dec 2026';
const L = (a, b = []) => ['automation', 'api', ...a, ...b];
const T = 'tests/api/api-supplier-crud.spec.ts';
const steps = (what) => `Steps: log in via POST /auth/login, then POST /supplier/suppliers with a normal body (name, legalName, status 2, productTypeIds [1], email, cityId, defaultCurrency {currencyId, isDefault:true, paymentTerm:1, paymentTermValue:30, advanceType:1, advanceValue:0}) but ${what}.`;
const plan = {
  epics: ['Supplier'],
  bugs: [
    { id: 'BUG-214', epic: 'Supplier', labels: L(['supplier-create', 'validation']), priority: 'High', summary: 'BUG-214: Supplier API saves a supplier with an invalid status (0, 4, 99, -1) (HTTP 201)',
      description: `Module: Supplier > create | Type: Validation | Severity: High
${steps('"status" set to 0, 4, 99 or -1')}
Actual: HTTP 201 and the supplier is created. The only statuses are 1 Approved, 2 On hold, 3 Blocked.
Expected: 4xx for any other value. A supplier with an unknown status is outside the status flow (Approved / On hold / Blocked) and the summary counts.
Environment: ${env} | Automated test: ${T} "status 0 / 4 / 99 / -1 is refused"
Test data: the suppliers made by the test were set to Blocked and deactivated.` },
    { id: 'BUG-215', epic: 'Supplier', labels: L(['supplier-create', 'server-error']), priority: 'High', summary: 'BUG-215: Supplier API returns HTTP 500 for a legal name of 300 characters',
      description: `Module: Supplier > create | Type: Server error | Severity: High
${steps('"legalName" of 300 characters')}
Actual: HTTP 500.
Expected: 400 with a message about the legal-name length (same family as KAN-195 "Legal name length", which was about the screen).
Environment: ${env} | Automated test: ${T} "a legal name of 300 characters is refused"` },
    { id: 'BUG-216', epic: 'Supplier', labels: L(['supplier-create', 'validation']), priority: 'Medium', summary: 'BUG-216: Supplier API saves a name of 151 characters (the limit is 150)',
      description: `Module: Supplier > create | Type: Validation | Severity: Medium
${steps('"name" of 151 characters')}
Actual: HTTP 201, saved in full.
Expected: refused, like the Core master lists (limit 150).
Environment: ${env} | Automated test: ${T} "a name of 151 characters is refused"` },
    { id: 'BUG-217', epic: 'Supplier', labels: L(['supplier-create', 'validation']), priority: 'Medium', summary: 'BUG-217: Supplier API saves an email that is not an email ("not-an-email")',
      description: `Module: Supplier > create | Type: Validation | Severity: Medium
${steps('"email": "not-an-email"')}
Actual: HTTP 201, saved.
Expected: 4xx "invalid email" as the screen.
Environment: ${env} | Automated test: ${T} "an email that is not an email is refused"` },
    { id: 'BUG-218', epic: 'Supplier', labels: L(['supplier-create', 'currency', 'business-rule']), priority: 'Medium', summary: 'BUG-218: Supplier API saves a supplier whose only currency is NOT marked default',
      description: `Module: Supplier > create / currencies | Type: Business rule | Severity: Medium
${steps('"defaultCurrency.isDefault": false')}
Actual: HTTP 201 - a supplier with no default currency. Rule (16 Nov): a supplier always has a default currency; it can be changed but never removed.
Expected: 4xx, or the first currency is made the default.
Also seen on the existing data: 8 Approved suppliers have no currency at all (Marina Bay Hotel, Corniche Grand Hotel, Desert Rose Resort & Spa, Arabian Nights Tours, Desert Line Transfers, The Connaught Residency, Amrat Choudhary, ...) and 3 Approved suppliers have no city.
Environment: ${env} | Automated test: ${T} "a default currency that is not marked default is refused"` },
    { id: 'BUG-219', epic: 'Supplier', labels: L(['supplier-create', 'business-rule', 'question']), priority: 'Low', summary: 'BUG-219: QUESTION - the API refuses a second supplier with the same name (DUPLICATE_SUPPLIER_NAME) but the signed-off rule says the same name is allowed',
      description: `Module: Supplier > create | Type: Rule difference | Severity: Low
Steps: create a supplier, then create another one with exactly the same name.
Actual: 400 {"errorCode":"DUPLICATE_SUPPLIER_NAME","detail":"A supplier with this name already exists"}.
Rule on file (product owner, 16 Nov 2026): "Same supplier name is allowed, the code must be unique."
Expected: confirm which is right. If the rule changed, update the rule; if not, allow the same name.
Environment: ${env} | Automated test: ${T} "a second supplier with the same name is allowed"` },
    { id: 'BUG-220', epic: 'Supplier', labels: L(['supplier-all', 'not-found']), priority: 'Low', summary: 'BUG-220: Supplier sub-resources of a supplier that does not exist answer HTTP 200 with an empty list (not 404)',
      description: `Module: Supplier > currencies, contacts, addresses, documents | Type: Wrong status | Severity: Low
Steps: GET /supplier/suppliers/999999999/currencies (also /contacts, /addresses, /documents).
Actual: HTTP 200 and an empty list / empty object. The supplier itself (GET /supplier/suppliers/999999999) correctly gives 404.
Expected: 404 for all of them, so a client cannot mistake a wrong id for an empty supplier.
Environment: ${env} | Automated test: ${T} "GET ... of an unknown supplier is 404"` },
    { id: 'BUG-221', epic: 'Supplier', labels: L(['supplier-contacts', 'business-rule']), priority: 'Medium', summary: 'BUG-221: A contact can be added to a BLOCKED supplier (Blocked = nothing can be saved)',
      description: `Module: Supplier > contacts | Type: Business rule | Severity: Medium
Steps: create a supplier, set it to Blocked (3), then POST /supplier/suppliers/{id}/contacts with a valid contact.
Actual: the contact is saved. Editing the supplier itself IS refused (400 SUPPLIER_BLOCKED "This supplier is blocked. Approve it before making changes.").
Expected: the same refusal for contacts (and the other sub-data), as "Blocked = deactivated, nothing can be saved".
Environment: ${env} | Automated test: ${T} "nothing can be added to a Blocked supplier"` },
  ],
};
fs.writeFileSync('reports/Jira/pilot-api-bugs-plan-1dec-6.json', JSON.stringify(plan, null, 1));
console.log('bugs:', plan.bugs.length);
