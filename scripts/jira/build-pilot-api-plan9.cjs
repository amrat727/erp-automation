// Builds reports/Jira/pilot-api-bugs-plan-1dec-9.json: Supplier approval / second-endpoint findings (epic Supplier)
//   node scripts/jira/build-pilot-api-plan9.cjs && node scripts/jira/raise-pilot-api-bugs.mjs reports/Jira/pilot-api-bugs-plan-1dec-9.json
const fs = require('fs');
const env = 'STAGE API https://apiproxy.sahilprojects6856.workers.dev/pilot (Swagger: pilottest.runasp.net/swagger), company sb, 1 Dec 2026';
const L = (a, b = []) => ['automation', 'api', ...a, ...b];
const T = 'tests/api/api-supplier-second.spec.ts';
const plan = {
  epics: ['Supplier'],
  bugs: [
    { id: 'BUG-238', epic: 'Supplier', labels: L(['supplier-detail', 'validation']), priority: 'Medium', summary: 'BUG-238: Supplier detail PUT (/suppliers/{id}) does not validate: a 151 character name, a name of only spaces, an invalid email, a 300 character legal name and status 99 are all saved',
      description: `Module: Supplier > detail (second endpoint set) | Type: Validation | Severity: Medium
Steps: GET /suppliers/{id}, change ONE field and PUT /suppliers/{id} with (a) "name" of 151 characters, (b) "name": "   ", (c) "email": "not-an-email", (d) "legalName" of 300 characters, (e) "status": 99.
Actual: all are saved (HTTP 204). An EMPTY name is refused.
Expected: 4xx for each. The other endpoint (PUT /supplier/suppliers/{id}) does refuse status 0 / 4 / 99 / -1 on EDIT, so this endpoint is behind it.
Environment: ${env} | Automated test: ${T} "detail PUT input that must be refused"` },
    { id: 'BUG-239', epic: 'Supplier', labels: L(['supplier-create', 'validation']), priority: 'Low', summary: 'BUG-239: POST /suppliers demands a "Code" but ignores it - the supplier gets the next system code',
      description: `Module: Supplier > create (second endpoint) | Type: Contract | Severity: Low
Steps: POST /suppliers without "code" -> 400 "The Code field is required". POST /suppliers with "code": "QAAPI2-X" (and again with the same code for another supplier).
Actual: 201; the suppliers get DXB-233 and DXB-234 (system codes). The sent code is not used and no duplicate is possible - but the field is mandatory for nothing.
Expected: use the sent code (and refuse an existing one), or do not require it (as POST /supplier/suppliers).
Environment: ${env} | Automated test: ${T} "the Code that is sent is used"` },
    { id: 'BUG-240', epic: 'Supplier', labels: L(['supplier-contacts', 'second-endpoint']), priority: 'High', summary: 'BUG-240: POST /suppliers/{id}/contacts always answers "Contact Type \'Admin\' is deactivated" - no contact can be added through this endpoint',
      description: `Module: Supplier > contacts (second endpoint set) | Type: Bug | Severity: High
Steps: POST /suppliers/{id}/contacts with a valid contact and "contactTypeId": <an ACTIVE role> (for example id 54 "QA Auto API Contact role").
Actual: 400 {"errorCode":"INACTIVE_REFERENCE","detail":"Contact Type 'Admin' is deactivated and can no longer be selected."} - the same for any id, also when "contactTypeName" is sent. The first endpoint (POST /supplier/suppliers/{id}/contacts) accepts the same role and saves the contact.
Expected: the role that is sent is checked, not "Admin".
Note: the role "Admin" has been inactive since 18 Nov (audit), and there is no other active role in the company's master data apart from the QA one.
Environment: ${env} | Automated test: ${T} "a contact can be added through /suppliers/{id}/contacts with an ACTIVE role"` },
    { id: 'BUG-241', epic: 'Supplier', labels: L(['supplier-contacts', 'business-rule', 'second-endpoint']), priority: 'Medium', summary: 'BUG-241: PUT /suppliers/{id}/contacts/{contactId} lets the ONLY primary contact become non-primary (HTTP 204) - a supplier must have a primary contact',
      description: `Module: Supplier > contacts (second endpoint set) | Type: Business rule | Severity: Medium
Steps: a supplier with exactly one contact (primary). PUT /suppliers/{id}/contacts/{contactId} with "isPrimaryContact": false.
Actual: HTTP 204, the supplier has no primary contact. The first endpoint refuses the same change with 400 PRIMARY_CONTACT_REQUIRED ("A supplier must have a primary contact. Make another contact primary instead.").
Expected: the same rule on both endpoints.
Environment: ${env} | Automated test: ${T} "the only primary contact cannot be made non-primary through /suppliers/{id}/contacts"` },
  ],
};
fs.writeFileSync('reports/Jira/pilot-api-bugs-plan-1dec-9.json', JSON.stringify(plan, null, 1));
console.log('bugs:', plan.bugs.length);
