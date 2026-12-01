// Builds reports/Jira/pilot-api-bugs-plan-1dec-10.json: Supplier upload findings (epic Supplier)
//   node scripts/jira/build-pilot-api-plan10.cjs && node scripts/jira/raise-pilot-api-bugs.mjs reports/Jira/pilot-api-bugs-plan-1dec-10.json
const fs = require('fs');
const env = 'STAGE API https://apiproxy.sahilprojects6856.workers.dev/pilot (Swagger: pilottest.runasp.net/swagger), company sb, 1 Dec 2026';
const L = (a, b = []) => ['automation', 'api', ...a, ...b];
const T = 'tests/api/api-supplier-uploads.spec.ts';
const plan = {
  epics: ['Supplier'],
  bugs: [
    { id: 'BUG-242', epic: 'Supplier', labels: L(['supplier-documents', 'uploads', 'security']), priority: 'High', summary: 'BUG-242: Uploaded supplier documents (PAN / TAN / VAT scans) can be read by ANYONE without logging in',
      description: `Module: Supplier > Documents > upload | Type: Security | Severity: High
Steps: POST /supplier/suppliers/{id}/documents/upload with a PDF -> {"url":"/uploads/suppliers/<32 hex>.pdf"}. Then request ${'https://apiproxy.sahilprojects6856.workers.dev/pilot'}<url> WITHOUT any Authorization header.
Actual: HTTP 200 and the file. The same for images (/uploads/supplier-products/...), which may be public on purpose, but tax and company documents are not product pictures.
Expected: documents need a login (and the right company), e.g. 401/403, or a short-lived signed link. The random file name is the only protection today; anyone who sees a URL (logs, emails, browser history) can open the document.
Note: a freshly uploaded file answers 404 for a second or two before it can be read (seen once).
Environment: ${env} | Automated test: ${T} "an uploaded document is NOT readable without a login"` },
    { id: 'BUG-243', epic: 'Supplier', labels: L(['supplier-documents', 'uploads', 'not-found']), priority: 'Medium', summary: 'BUG-243: A document can be uploaded for a supplier that does not exist (HTTP 200, file stored)',
      description: `Module: Supplier > Documents > upload | Type: Validation | Severity: Medium
Steps: POST /supplier/suppliers/999999999/documents/upload with a small PDF.
Actual: HTTP 200 and a url - the file is stored for nobody. (The images endpoint answers 4xx for the same call.)
Expected: 404.
Environment: ${env} | Automated test: ${T} "an unknown supplier id gives 404" (documents)` },
    { id: 'BUG-244', epic: 'Supplier', labels: L(['supplier-documents', 'uploads', 'business-rule']), priority: 'Medium', summary: 'BUG-244: A document can be uploaded to a BLOCKED supplier (Blocked = nothing can be saved)',
      description: `Module: Supplier > Documents > upload | Type: Business rule | Severity: Medium
Steps: set a supplier to Blocked (3), then POST /supplier/suppliers/{id}/documents/upload with a PDF.
Actual: HTTP 200, the file is stored. (The images upload to a Blocked supplier IS refused.) See also BUG-221 (contacts) for the same rule.
Expected: refused like every other change to a Blocked supplier (400 SUPPLIER_BLOCKED).
Environment: ${env} | Automated test: ${T} "a documents upload to a Blocked supplier is refused"` },
    { id: 'BUG-245', epic: 'Supplier', labels: L(['supplier-images', 'uploads', 'security']), priority: 'Medium', summary: 'BUG-245: Image upload accepts a program file named .png / .pdf (content is not checked), and a PDF is accepted as an "image"',
      description: `Module: Supplier > Images > upload | Type: Security / validation | Severity: Medium
Steps: POST /supplier/suppliers/{id}/images/upload with a file named "disguised.png" (and "disguised.pdf") whose bytes start with "MZ" (a Windows program).
Actual: HTTP 200, stored as .png / .pdf. The error message of the endpoint says "Only PDF, JPG, JPEG, PNG, GIF or DOCX files are allowed" - so the images endpoint also takes PDF and DOCX.
Expected: only real images (the content is checked, not only the name). Correct already: .exe .bat .js .html .php .sh .dll .jsp .svg and ".pdf.exe" are refused, and the documents endpoint refuses disguised programs.
Environment: ${env} | Automated test: ${T} "a program disguised with a harmless name" (images)` },
    { id: 'BUG-246', epic: 'Supplier', labels: L(['supplier-images', 'uploads']), priority: 'Low', summary: 'BUG-246: Image upload over the size limit answers "supplierId: The value \'undefined\' is not valid" instead of a size message',
      description: `Module: Supplier > Images > upload | Type: Wrong message | Severity: Low
Steps: POST /supplier/suppliers/{id}/images/upload with a file of 5 MB + 1 byte (also 12 MB).
Actual: HTTP 400 {"errors":{"supplierId":["The value 'undefined' is not valid."]}} - nothing about the size.
Expected: a message that names the 5 MB limit (the documents upload does this correctly).
Environment: ${env} | Automated test: ${T} "a file of 5 MB + 1 byte is refused with a message that names the size" (images)` },
  ],
};
fs.writeFileSync('reports/Jira/pilot-api-bugs-plan-1dec-10.json', JSON.stringify(plan, null, 1));
console.log('bugs:', plan.bugs.length);
