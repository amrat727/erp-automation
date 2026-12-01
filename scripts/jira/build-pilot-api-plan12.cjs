// Builds reports/Jira/pilot-api-bugs-plan-1dec-12.json: remaining Agent API findings (epic Agent)
//   node scripts/jira/build-pilot-api-plan12.cjs && node scripts/jira/raise-pilot-api-bugs.mjs reports/Jira/pilot-api-bugs-plan-1dec-12.json
const fs = require('fs');
const env = 'STAGE API https://apiproxy.sahilprojects6856.workers.dev/pilot (Swagger: pilottest.runasp.net/swagger), company sb, 1 Dec 2026';
const L = (a) => ['automation', 'api', ...a];
const T = 'tests/api/api-agent-other.spec.ts';
const plan = { epics: ['Agent'], bugs: [
  { id: 'BUG-258', epic: 'Agent', labels: L(['agent-tiers', 'validation']), priority: 'Low', summary: 'BUG-258: Agent tier can be saved with a negative rank (-1)',
    description: `Module: Agent > Tiers | Type: Validation | Severity: Low
Steps: POST /commercial/agent-tiers with {"name":"QA Tier","rank":-1,"isActive":true}.
Actual: HTTP 200, the tier is saved with rank -1. (Empty name, name of only spaces and a 300 character name ARE refused.)
Expected: 400 - a rank is a position and cannot be negative.
Environment: ${env} | Automated test: ${T} "refused: empty name, name of 300 characters, negative rank"` },
  { id: 'BUG-259', epic: 'Agent', labels: L(['agent-image', 'uploads', 'security']), priority: 'Medium', summary: 'BUG-259: Agent profile image upload accepts a program file named .png (content is not checked)',
    description: `Module: Agent > profile image | Type: Security / validation | Severity: Medium
Steps: POST /agent/agents/{id}/image with a file "disguised.png" whose bytes start with "MZ" (a Windows program).
Actual: HTTP 200, stored under /uploads/agents/. Same family as PAPI-69 (supplier images). Program, html, js, svg, txt, empty files and PDF ARE refused by name/type.
Expected: only real images - the content is checked, not only the name.
Environment: ${env} | Automated test: ${T} "a program disguised as .png is refused"` },
  { id: 'BUG-260', epic: 'Agent', labels: L(['agent-currencies', 'not-found']), priority: 'Low', summary: 'BUG-260: Agent currency line calls (bank-accounts, active, set-default, edit, delete) for a currency the agent does not have answer 400, not 404',
    description: `Module: Agent > currencies | Type: Wrong status | Severity: Low
Steps: PUT /agent/agents/{id}/currencies/999999999/bank-accounts, PUT .../active, PUT .../set-default, PUT .../currencies/999999999, DELETE .../currencies/999999999.
Actual: HTTP 400 (validation error) - same family as PAPI-80 (not-found answered with 400 / 200).
Expected: 404 for an unknown currency line.
Environment: ${env} | Automated test: ${T} "a currency the agent does not have -> 404", "currency line: active switch, unknown currency, set-default"` },
] };
fs.writeFileSync('reports/Jira/pilot-api-bugs-plan-1dec-12.json', JSON.stringify(plan, null, 1));
console.log('bugs:', plan.bugs.length);
