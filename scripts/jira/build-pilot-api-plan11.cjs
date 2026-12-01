// Builds reports/Jira/pilot-api-bugs-plan-1dec-11.json: Agent API findings (epic Agent)
//   node scripts/jira/build-pilot-api-plan11.cjs && node scripts/jira/raise-pilot-api-bugs.mjs reports/Jira/pilot-api-bugs-plan-1dec-11.json
const fs = require('fs');
const env = 'STAGE API https://apiproxy.sahilprojects6856.workers.dev/pilot (Swagger: pilottest.runasp.net/swagger), company sb, 1 Dec 2026';
const L = (a, b = []) => ['automation', 'api', ...a, ...b];
const C = 'tests/api/api-agent-crud.spec.ts', E = 'tests/api/api-agent-edge.spec.ts';
const plan = {
  epics: ['Agent'],
  bugs: [
    { id: 'BUG-247', epic: 'Agent', labels: L(['agent-create', 'agent-edit', 'status', 'validation']), priority: 'High', summary: 'BUG-247: Agent create and edit accept status 0, 4 and 99 - the agent is saved with that number and the summary stops adding up',
      description: `Module: Agent > create / edit | Type: Validation | Severity: High
Steps: POST /agent/agents (and PUT /agent/agents/{id}) with "status": 99 (also 0 and 4); all other fields valid.
Actual: HTTP 201 / 200, the agent is saved with status 99 (GET shows "status":99). GET /agent/agents/summary then answers active 44 but approved 11 + onHold 1 + blocked 31 = 43: the agent is in none of the three groups.
Expected: 400 - only 1 Approved, 2 On hold, 3 Blocked exist.
Environment: ${env} | Automated tests: ${C} "create refused: status 0 / 4 / 99", ${E} "edit refused: status 0 / 4 / 99"` },
    { id: 'BUG-248', epic: 'Agent', labels: L(['agent-create', 'agent-edit', 'validation']), priority: 'Medium', summary: 'BUG-248: Agent name can be empty or only spaces on create and on edit (HTTP 201 / 200)',
      description: `Module: Agent > create / edit | Type: Validation | Severity: Medium
Steps: POST /agent/agents with "agentName": "" and with "agentName": "    "; the same with PUT /agent/agents/{id}.
Actual: 201 on create, 200 on edit, the agent is saved with a blank name ("agentName":""). The e-mail field IS validated (EMAIL_REQUIRED).
Expected: 400 AGENT_NAME_REQUIRED style message.
Environment: ${env} | Automated tests: ${C} "create refused: empty name / name of only spaces", ${E} "edit refused: empty name / name of only spaces"` },
    { id: 'BUG-249', epic: 'Agent', labels: L(['agent-create', 'agent-edit', 'validation', 'server-error']), priority: 'Medium', summary: 'BUG-249: Agent name of 300 characters answers HTTP 500 "An unexpected error occurred" (create and edit)',
      description: `Module: Agent > create / edit | Type: Server error | Severity: Medium
Steps: POST /agent/agents (and PUT /agent/agents/{id}) with an "agentName" of 300 characters.
Actual: HTTP 500 {"title":"An unexpected error occurred","status":500}.
Expected: 400 with the maximum length. (A 100 character name is accepted and kept in full.)
Environment: ${env} | Automated tests: ${C} "create refused: name of 300 characters", ${E} "edit refused: name of 300 characters"` },
    { id: 'BUG-250', epic: 'Agent', labels: L(['agent-create', 'agent-edit', 'validation', 'server-error']), priority: 'Medium', summary: 'BUG-250: Agent create with an unknown country, currency or exchange type, and edit with an unknown country, answer HTTP 500',
      description: `Module: Agent > create / edit | Type: Server error | Severity: Medium
Steps: POST /agent/agents with "defaultCountryId": 0 (or 999999999); with "defaultCurrencyId": 999999999; with "exchangeTypeId": 999999999. Then PUT /agent/agents/{id} with "defaultCountryId": 999999999.
Actual: HTTP 500 {"title":"An unexpected error occurred","status":500} in all four cases.
Expected: 400 with the field name, like the sales channel (SALES_CHANNEL_NOT_FOUND) and the account manager (ACCOUNT_MANAGER_NOT_FOUND), which are refused correctly on create.
Environment: ${env} | Automated tests: ${C} "create refused: country 0 / country that does not exist / currency / exchange type", ${E} "edit refused: country that does not exist"` },
    { id: 'BUG-251', epic: 'Agent', labels: L(['agent-create', 'agent-edit', 'validation']), priority: 'Low', summary: 'BUG-251: Agent segment 0 / 3 (create) and 9 (edit), and payment term type 0 / 9 (create) are accepted and saved',
      description: `Module: Agent > create / edit | Type: Validation | Severity: Low
Steps: POST /agent/agents with "segment": 0 (and 3); with "paymentTerm": 0 (and 9). PUT /agent/agents/{id} with "segment": 9.
Actual: HTTP 201 / 200. The currency line then shows "paymentTermName":"9" (not a name). Only 1 and 2 exist for segment, 1 to 5 for the payment term type.
Expected: 400. (Client type 3 and -1 ARE refused.)
Environment: ${env} | Automated tests: ${C} "create refused: segment 0 / segment 3 / payment term type 0 / 9", ${E} "edit refused: segment 9"` },
    { id: 'BUG-252', epic: 'Agent', labels: L(['agent-create', 'business-rule', 'account-manager']), priority: 'Medium', summary: 'BUG-252: Agent can be created without an account manager (business rule: account manager is required)',
      description: `Module: Agent > create | Type: Business rule | Severity: Medium
Steps: POST /agent/agents without "accountManagerUserId".
Actual: HTTP 201, "accountManagerUserId":null. (An unknown user id is refused: ACCOUNT_MANAGER_NOT_FOUND.)
Expected: 400 - the product owner confirmed the account manager must be required (17 Nov answers).
Environment: ${env} | Automated test: ${C} "create refused: account manager missing"` },
    { id: 'BUG-253', epic: 'Agent', labels: L(['agent-edit', 'validation', 'sales-channel']), priority: 'Medium', summary: 'BUG-253: Agent edit accepts a sales channel that does not exist (HTTP 200); create refuses the same value',
      description: `Module: Agent > edit | Type: Validation | Severity: Medium
Steps: PUT /agent/agents/{id} with "salesChannelId": 999999999.
Actual: HTTP 200. POST /agent/agents with the same value answers 400 SALES_CHANNEL_NOT_FOUND ("That sales channel doesn't exist.").
Expected: the same 400 on edit.
Environment: ${env} | Automated test: ${E} "edit refused: sales channel that does not exist"` },
    { id: 'BUG-254', epic: 'Agent', labels: L(['agent-address', 'validation', 'server-error']), priority: 'Low', summary: 'BUG-254: Agent address PUT accepts an invalid e-mail and address type 9 (HTTP 204)',
      description: `Module: Agent > addresses | Type: Validation | Severity: Low
Steps: PUT /agent/agents/{id}/addresses with "email": "nope"; with "addressType": 9.
Actual: HTTP 204 both times. (A phone of "abc!!" and an unknown product list ARE refused.)
Expected: 400. Only address types 1 and 2 exist.
Environment: ${env} | Automated tests: ${C} "refused: address with an invalid e-mail", "refused: address type 9"` },
    { id: 'BUG-255', epic: 'Agent', labels: L(['agent-not-found', 'not-found']), priority: 'Medium', summary: 'BUG-255: Agent sub-resources for an agent that does not exist: currencies / addresses / products answer 200 [], wallet / ledger / credit-requests / top-ups / currencies / products answer 400, addresses PUT answers 500',
      description: `Module: Agent > sub-resources | Type: Wrong status | Severity: Medium
Steps: use an agent id that does not exist (999999999, and also 0 for the reads).
Actual:
- GET /agent/agents/{id}/currencies, /addresses, /products -> 200 with [] (a screen would show an empty agent). Also for id 0.
- GET .../wallet, .../wallet/ledger, .../credit-requests -> 400 AGENT_NOT_FOUND.
- POST .../wallet/topups, POST .../currencies, PUT .../products -> 400 AGENT_NOT_FOUND.
- PUT .../addresses -> HTTP 500.
- PUT /agent/credit-requests/999999999/resolve -> 400 CREDIT_REQUEST_NOT_FOUND.
Expected: 404 everywhere, as GET /agent/agents/{id}, /credit, /commercial, /supplier-access, /on-behalf, /portal-users, /cart already do (same family as PAPI-44 for suppliers).
Environment: ${env} | Automated tests: ${E} "an agent that does not exist -> 404" (currencies, addresses, wallet, wallet/ledger, products, credit-requests), "writes on the sub-resources of an agent that does not exist -> 404"` },
    { id: 'BUG-256', epic: 'Agent', labels: L(['agent-list', 'paging', 'server-error']), priority: 'Medium', summary: 'BUG-256: Agent list answers HTTP 500 for page=0, page=-1 and pageSize=-5',
      description: `Module: Agent > list | Type: Server error | Severity: Medium
Steps: GET /agent/agents?page=0&pageSize=5 (also page=-1, and page=1&pageSize=-5).
Actual: HTTP 500. Same family as PAPI-27 (Core and Supplier lists).
Expected: 400, or the first page / the default page size.
Environment: ${env} | Automated tests: ${E} "page 0", "negative page", "negative page size"` },
    { id: 'BUG-257', epic: 'Agent', labels: L(['agent-cart', 'server-error']), priority: 'Medium', summary: 'BUG-257: POST /agent/agents/{id}/cart/items with an item that does not exist answers HTTP 500',
      description: `Module: Agent > cart | Type: Server error | Severity: Medium
Steps: POST /agent/agents/{id}/cart/items with {"productType":"hotel","shoppingSessionId":"x","itemId":"nope"}.
Actual: HTTP 500 {"title":"An unexpected error occurred","status":500}.
Expected: 400 / 404 that says the item or the session is not known.
Environment: ${env} | Automated test: ${E} "cart of an agent: items with unknown ids are refused without 500"` },
  ],
};
fs.writeFileSync('reports/Jira/pilot-api-bugs-plan-1dec-11.json', JSON.stringify(plan, null, 1));
console.log('bugs:', plan.bugs.length);
