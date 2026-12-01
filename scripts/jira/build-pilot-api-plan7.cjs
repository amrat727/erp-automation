// Builds reports/Jira/pilot-api-bugs-plan-1dec-7.json: Supplier sub-resource findings (epic Supplier) + 1 Core audit finding
//   node scripts/jira/build-pilot-api-plan7.cjs && node scripts/jira/raise-pilot-api-bugs.mjs reports/Jira/pilot-api-bugs-plan-1dec-7.json
const fs = require('fs');
const env = 'STAGE API https://apiproxy.sahilprojects6856.workers.dev/pilot (Swagger: pilottest.runasp.net/swagger), company sb, 1 Dec 2026';
const L = (a, b = []) => ['automation', 'api', ...a, ...b];
const T = 'tests/api/api-supplier-sub.spec.ts';
const plan = {
  epics: ['Supplier', 'Core'],
  bugs: [
    { id: 'BUG-222', epic: 'Supplier', labels: L(['supplier-contacts', 'validation', 'business-rule']), priority: 'Medium', summary: 'BUG-222: Supplier contacts: the same email is saved twice in one supplier (also in other capitals) - rule says no duplicate emails',
      description: `Module: Supplier > Contacts | Type: Business rule | Severity: Medium
Steps: POST /supplier/suppliers/{id}/contacts twice with the same "email" (second time also "EMAIL@X.COM" in capitals), different names.
Actual: both return HTTP 201; the supplier has two contacts with the same email. Also seen on existing data: "Amrat Testing Partner" has a repeated email.
Expected: 4xx duplicate-email message (rule 16 Nov: contact email mandatory, no duplicate emails).
Environment: ${env} | Automated test: ${T} "the same email twice in one supplier is refused" / "in other capitals"` },
    { id: 'BUG-223', epic: 'Supplier', labels: L(['supplier-contacts', 'validation']), priority: 'Medium', summary: 'BUG-223: Supplier contacts: a contact with an EMPTY name or a name of only spaces is saved (HTTP 201)',
      description: `Module: Supplier > Contacts | Type: Validation | Severity: Medium
Steps: POST /supplier/suppliers/{id}/contacts with "name": "" and with "name": "   ".
Actual: HTTP 201 both times; nameless contacts appear in the supplier.
Expected: 4xx "name is required".
Note: also on the existing data, 7 QA suppliers have an active contact WITHOUT an email (the email is mandatory by the rule); creating a contact with no email is refused today, so those came from an older build.
Environment: ${env} | Automated test: ${T} "an empty name is refused" / "a name of only spaces is refused"` },
    { id: 'BUG-224', epic: 'Supplier', labels: L(['supplier-contacts', 'server-error']), priority: 'High', summary: 'BUG-224: Supplier contacts: HTTP 500 for a name of 151 characters, a contact role that does not exist, no role (0) or an 80 character phone number',
      description: `Module: Supplier > Contacts | Type: Server error | Severity: High
Steps: POST /supplier/suppliers/{id}/contacts with (a) "name" of 151 characters, (b) "contactTypeId": 999999999, (c) "contactTypeId": 0, (d) "phone" of 80 digits.
Actual: HTTP 500 for each.
Expected: 400 with a clear message for each (name limit 150, role must exist, role is required, phone length).
Also: an INACTIVE role ("Admin") is refused correctly. Note the ERP has NO active contact role at the moment ("Admin" was deactivated on 18 Nov), so no contact can be added from the screen.
Environment: ${env} | Automated test: ${T} "contact input that must be refused"` },
    { id: 'BUG-225', epic: 'Supplier', labels: L(['supplier-currencies', 'validation']), priority: 'Low', summary: 'BUG-225: Supplier currency: an advance type that does not exist (99) is saved',
      description: `Module: Supplier > Currencies / payment terms | Type: Validation | Severity: Low
Steps: POST /supplier/suppliers/{id}/currencies with "advanceType": 99 (valid: 1 Percentage, 2 Amount).
Actual: saved (HTTP 2xx).
Expected: 4xx. Correct already: payment due days -1 / 366 / 1.5, a negative advance, an advance over 100 percent, an unknown payment term and a currency that does not exist are refused; days 0 and 365 are accepted.
Environment: ${env} | Automated test: tests/api/api-supplier-sub.spec.ts "an unknown advance type (99) is refused"` },
    { id: 'BUG-226', epic: 'Supplier', labels: L(['supplier-bank', 'validation', 'server-error']), priority: 'Medium', summary: 'BUG-226: Supplier bank details: an account number with letters is saved, and a 500 character "Pay to" gives HTTP 500',
      description: `Module: Supplier > Bank details | Type: Validation | Severity: Medium
Steps: PUT /supplier/suppliers/currencies/{supplierCurrencyId}/bank with (a) "accountNumber": "ABCD-EFGH", (b) "payTo" of 500 characters.
Actual: (a) saved; (b) HTTP 500.
Expected: 4xx for both. Correct already: an IBAN with a wrong check digit, "ABC", symbols, and a SWIFT code of "X" are refused (rule: IBAN validated).
Environment: ${env} | Automated test: ${T} "bank input that must be refused"` },
    { id: 'BUG-227', epic: 'Supplier', labels: L(['supplier-addresses', 'validation']), priority: 'Medium', summary: 'BUG-227: Supplier address: an invalid email, an address type that does not exist (9) and an empty address line are saved',
      description: `Module: Supplier > Addresses | Type: Validation | Severity: Medium
Steps: PUT /supplier/suppliers/{id}/addresses with (a) "email": "not-an-email", (b) "addressType": 9 (valid: 1, 2), (c) "addressLine1": "".
Actual: all three are saved (HTTP 204).
Expected: 4xx for each.
Environment: ${env} | Automated test: ${T} "address, document and content input that must be refused"` },
    { id: 'BUG-228', epic: 'Supplier', labels: L(['supplier-addresses', 'server-error']), priority: 'High', summary: 'BUG-228: Supplier address: HTTP 500 for a country or city that does not exist, and for an address line of 1000 characters',
      description: `Module: Supplier > Addresses | Type: Server error | Severity: High
Steps: PUT /supplier/suppliers/{id}/addresses with (a) "countryId": 999999999, (b) "cityId": 999999999, (c) "addressLine1" of 1000 characters.
Actual: HTTP 500 for each.
Expected: 400 with a clear message.
Environment: ${env} | Automated test: ${T} "a country that does not exist / a city that does not exist / an address line of 1000 characters"` },
    { id: 'BUG-229', epic: 'Supplier', labels: L(['supplier-documents', 'validation', 'business-rule']), priority: 'Medium', summary: 'BUG-229: Supplier documents: tax numbers are not validated (PAN "XYZ" and "!!!!!!!!!!" saved) and brochure values / frequency accept nonsense',
      description: `Module: Supplier > Documents | Type: Validation | Severity: Medium
Steps: PUT /supplier/suppliers/{id}/documents with (a) "pan": "XYZ", (b) "pan": "!!!!!!!!!!", (c) "brochureValue": -5, (d) "brochureType": 1 (percentage) with "brochureValue": 150, (e) "brochureFrequency": 9 (valid 1-4).
Actual: all saved (HTTP 200).
Expected: 4xx (rule 16 Nov: tax numbers validated per country; a percentage cannot be negative or over 100).
Environment: ${env} | Automated test: ${T} "documents: ... is refused"` },
    { id: 'BUG-230', epic: 'Supplier', labels: L(['supplier-products', 'business-rule']), priority: 'Medium', summary: 'BUG-230: Supplier products: DELETE removes the product completely (next GET is 404) - rule says products are deactivated, never deleted',
      description: `Module: Supplier > Products | Type: Business rule | Severity: Medium
Steps: create a Transfer product (POST /suppliers/{id}/products with serviceCategoryId 10, serviceTypeId 4), then DELETE /suppliers/products/{id}.
Actual: 204, then GET /suppliers/products/{id} = 404 and the product is gone from the list.
Expected: the product stays, inactive (rule 16 Nov: "Products / contracts / allotments are deactivated, never deleted"), as suppliers and contacts do.
Note: this product had no contract; if deleting an unused product is allowed on purpose, please confirm.
Environment: ${env} | Automated test: ${T} "deactivate (DELETE): inactive, the product stays"` },
    { id: 'BUG-231', epic: 'Supplier', labels: L(['supplier-products', 'validation']), priority: 'Low', summary: 'BUG-231: Supplier products: a product name of 151 characters is saved',
      description: `Module: Supplier > Products | Type: Validation | Severity: Low
Steps: POST /suppliers/{id}/products with "serviceName" of 151 characters.
Actual: HTTP 201, saved in full.
Expected: refused (limit 150 elsewhere). Correct already: an empty name, an unknown service type / category are refused; the supplier id in the path wins over a different id in the body.
Environment: ${env} | Automated test: ${T} "a product name of 151 characters is refused"` },
    { id: 'BUG-232', epic: 'Core', labels: L(['core-audit', 'audit']), priority: 'Low', summary: 'BUG-232: Audit history: the "Deactivated" entry of a record lists no changed field (isActive true -> false is missing)',
      description: `Module: Core > Audit | Type: Audit data | Severity: Low
Steps: GET /core/audit?Page=1&PageSize=20&entityName=ContactType&entityId=1 (the role "Admin", deactivated on 18 Nov 2026).
Actual: the "Deactivated" entry has "changes": [] - no property, no old value, no new value. The "Created" entry does list the changed property (Name).
Expected: rule (16 Nov): "Audit history must log every changed field with old and new value" - here IsActive true -> false.
Environment: ${env} | Automated test: to add (tests/api/api-core-reads.spec.ts, audit section)` },
  ],
};
fs.writeFileSync('reports/Jira/pilot-api-bugs-plan-1dec-7.json', JSON.stringify(plan, null, 1));
console.log('bugs:', plan.bugs.length);
