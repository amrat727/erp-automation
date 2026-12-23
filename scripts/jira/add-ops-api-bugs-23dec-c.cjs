// Adds the third batch of 23 Dec Operations API bugs (resource mapping) to reports/Jira/pilot-api-bugs-plan-23dec.json.
const fs = require('fs');
const p = 'reports/Jira/pilot-api-bugs-plan-23dec.json';
const plan = JSON.parse(fs.readFileSync(p, 'utf8'));
const H = 'Found on 23 Dec 2026 on company DMC (API https://pilottest.runasp.net), signed in as the company admin. Test: tests/api/operations/api-operations-cleanup.spec.ts.\n';
const have = new Set(plan.bugs.map(b => b.id));
const b = (id, priority, labels, summary, desc) => { if (!have.has(id)) plan.bugs.push({ id, epic: 'Operations', priority, labels: ['automation', 'operations', ...labels], summary: `${id}: ${summary}`, description: H + desc }); };

b('BUG-450', 'Low', ['resource', 'mapping'], 'A driver -> vehicle link cannot be switched off after the driver is switched off ("Selected source resource is deactivated")',
`Steps: Core > Resource mapping, link 26: driver Yousef Haddad (API) -> vehicle Toyota Camry (API) - Dubai Q 40518, primary, active.
1. Switch off the driver (PUT /core/resource/82 with isActive false) -> 200.
2. Switch off the link: PUT /core/resource/mappings/26 {"sourceResourceId":82,"targetResourceId":85,"isPrimary":true,"isActive":false}.
Actual: HTTP 400 "Selected source resource is deactivated." (SOURCE_RESOURCE_INACTIVE). The only way to switch the link off is to switch the driver back on first, switch the link off, then switch the driver off again.
Expected: the "must be active" check applies when a link is created or switched ON, not when it is switched off. Better still: switching off a driver or vehicle also switches off (or warns about) its active links, so a left driver does not stay as "primary driver" of a car.`);

fs.writeFileSync(p, JSON.stringify(plan, null, 1));
console.log(plan.bugs.map(x => x.id).join(' '));
