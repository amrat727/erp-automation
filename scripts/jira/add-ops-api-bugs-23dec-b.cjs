// Adds the second batch of 23 Dec Operations API bugs (equipment, allowance sheets) to reports/Jira/pilot-api-bugs-plan-23dec.json.
const fs = require('fs');
const p = 'reports/Jira/pilot-api-bugs-plan-23dec.json';
const plan = JSON.parse(fs.readFileSync(p, 'utf8'));
const H = 'Found on 23 Dec 2026 on company DMC (API https://pilottest.runasp.net), signed in as the company admin. Test: tests/api/operations/api-operations-validation.spec.ts.\n';
const have = new Set(plan.bugs.map(b => b.id));
const b = (id, priority, labels, summary, desc) => { if (!have.has(id)) plan.bugs.push({ id, epic: 'Operations', priority, labels: ['automation', 'operations', ...labels], summary: `${id}: ${summary}`, description: H + desc }); };

b('BUG-448', 'Medium', ['equipment'], 'Equipment can be issued with a date in the future (1 Jan 2028) - the item is then stuck until that date',
`Steps: Operations > Equipment, own item "First Aid Kit (API) #01" (type First Aid Kit (API)), nobody holds it.
POST /operations/equipment/91/issue {"to":{"kind":1,"resourceId":84},"at":"2028-01-01T09:00:00Z"} (issue to guide Mariam Saleh (API) on 1 Jan 2028).
Actual: HTTP 200, the item shows held by Mariam Saleh since 01-01-2028. Because every later movement must be after the last one, the item cannot be returned or transferred with today's date any more ("This item is already out" / time before the last movement) - we had to return it dated 1 Jan 2028 too, so its history now holds two 2028 entries. Same for kits #03 / #04.
Expected: issue / transfer / return dates in the future are refused (at most today, maybe a few minutes of clock tolerance), so the "held by" list and history stay true.
Refused correctly: return of an item nobody holds, issue of an item already out, return dated before the issue, issue to an unknown / inactive person, to a vehicle, of a non-equipment resource, holder kind 9, transfer to the current holder, empty body.`);

b('BUG-449', 'Medium', ['allowance-sheet'], 'Allowance sheet line accepts an adjustment of -10,000 - the staff member\'s total becomes AED -9,875',
`Steps: Operations > Allowance sheets, sheet AS-000001 (Draft, 26-27 Jan 2027, only our test chauffeur Omar Farouk (API)), line 1 = transfer 000823 at the day rate AED 125.
PUT /operations/allowance-sheets/1/lines/1 with extras 0, adjustment -10000, adjustmentReason "deduction".
Actual: HTTP 200; line total and sheet total = AED -9,875.00. Approving / posting such a sheet would book a negative allowance (money owed by the driver) through the allowance journal.
Expected: the line total cannot go below zero (a deduction larger than the allowance is refused, or has to go through staff payables as a recovery), and very large adjustments need a limit or a second confirmation.
Refused correctly: adjustment without a reason, actual end before start, negative extras, unknown line. The line was set back to 125 + 25 extras + 10 = AED 160.`);

fs.writeFileSync(p, JSON.stringify(plan, null, 1));
console.log(plan.bugs.map(x => x.id).join(' '));
