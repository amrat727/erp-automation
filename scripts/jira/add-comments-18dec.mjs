// Adds the 18 Dec 2026 API re-run comments (still failing / new variants) to existing Jira bugs.
//   node scripts/jira/add-comments-18dec.mjs
import 'dotenv/config';
import fs from 'fs';
const cfg = JSON.parse(fs.readFileSync('reports/Jira/jira-structure.json', 'utf8'));
const BASE = cfg.site.replace(/\/$/, '');
const auth = 'Basic ' + Buffer.from(`${process.env.JIRA_EMAIL}:${process.env.JIRA_API_TOKEN}`).toString('base64');
const adf = t => ({ type: 'doc', version: 1, content: t.split('\n').filter(l => l.trim()).map(l => ({ type: 'paragraph', content: [{ type: 'text', text: l }] })) });
const T = 'Re-checked 18 Dec 2026 (full API re-run on DMC, tests/api/resource/api-resource-validation.spec.ts):';
const C = {
  'PAPI-178': `${T}\nStill open: own inactive mapping 19 (driver 76 Farhan Siddiqui -> vehicle 75) switched back on as PRIMARY while mapping 17 (76 -> 77) is the active primary: HTTP 200, two active primaries. Put back to inactive after the check.\nNote: a NEW mapping of the same pair answers 400 DUPLICATE_KEY only because the inactive one still holds the pair.`,
  'PAPI-179': `${T}\nStill open: own inactive mapping 18 (vehicle 77 -> driver 76, the reversed pair) switched back on: HTTP 200, both directions active for the same pair. Put back to inactive after the check.`,
  'PAPI-180': `${T}\nStill open on edit (empty name and spaces-only name both saved, 200).\nNEW: also on CREATE - POST /core/resource with name "" answers 201 (resource 78, switched off after the test).`,
  'PAPI-181': `${T}\nStill open: operating day "FUNDAY", operating days "MON,TUE" (not a list), time slot "NIGHT", city 999999 and vehicle category "PLANE" are all saved with 200 (record put back each time).`,
  'PAPI-182': `${T}\nStill open on edit (driver 76 renamed "Khalid Rahman", the name of another own driver: 200).\nNEW: also on CREATE - POST /core/resource with a second driver "Farhan Siddiqui" answers 201 (resource 79, switched off after the test). A vehicle with a duplicate name IS refused.`,
  'KAN-305': `${T}\nAPI still stores Passenger Capacity 0, -3 and 4.5 (200).\nNEW value: 10,000 seats is also accepted. Record put back each time.`,
  'KAN-306': `${T}\nAPI still stores a Date of Birth in the future (14 Jun 2030), 200.\nNEW value: 1 Jan 1850 is also accepted. Record put back each time.`,
};
for (const [k, body] of Object.entries(C)) {
  const r = await fetch(`${BASE}/rest/api/3/issue/${k}/comment`, { method: 'POST', headers: { Authorization: auth, Accept: 'application/json', 'Content-Type': 'application/json' }, body: JSON.stringify({ body: adf(body) }) });
  console.log(k, r.status);
}
